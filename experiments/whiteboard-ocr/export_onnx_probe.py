"""Offline conversion and tensor-level parity probe; not application code.
No private images, model outputs used as inputs, or reference-based corrections.
The fixture tensors isolate model/runtime parity from browser DB postprocessing.
"""
import argparse
import hashlib
import json
import os
import subprocess
import sys
from pathlib import Path
os.environ.update(HF_HUB_OFFLINE="1", TRANSFORMERS_OFFLINE="1",
                  PADDLE_PDX_DISABLE_MODEL_SOURCE_CHECK="True", OMP_THREAD_LIMIT="1")
import cv2
import numpy as np
import onnx
import onnxruntime as ort
import paddle
import yaml
from PIL import Image, ImageDraw, ImageFont
from prepare_models import verify_weights

MODELS = {"det": "PP-OCRv5_mobile_det", "rec": "en_PP-OCRv5_mobile_rec"}
def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def convert(root, out, key):
    model = root / MODELS[key]
    target = out / (key + ".onnx")
    # The approved source uses Paddle PIR JSON, not legacy pdmodel.
    subprocess.run([str(Path(sys.executable).with_name("paddle2onnx")),
                    "--model_dir", str(model), "--model_filename", "inference.json",
                    "--params_filename", "inference.pdiparams", "--save_file", str(target),
                    "--opset_version", "17", "--enable_onnx_checker", "True"], check=True, timeout=300)
    onnx.checker.check_model(str(target), full_check=True)
    graph = onnx.load(str(target), load_external_data=False)
    if any(t.data_location == onnx.TensorProto.EXTERNAL for t in graph.graph.initializer):
        raise RuntimeError("External model data is not permitted in this probe")
    return target

def native_predictor(root, key):
    directory = root / MODELS[key]
    cfg = paddle.inference.Config(str(directory/"inference.json"), str(directory/"inference.pdiparams"))
    cfg.disable_gpu()
    cfg.set_cpu_math_library_num_threads(1)
    cfg.disable_glog_info()
    return paddle.inference.create_predictor(cfg)

def native_run(pred, x):
    names = pred.get_input_names()
    assert len(names) == 1, names
    handle = pred.get_input_handle(names[0])
    handle.reshape(list(x.shape))
    handle.copy_from_cpu(x)
    assert pred.run() is not False
    outputs = [pred.get_output_handle(name).copy_to_cpu() for name in pred.get_output_names()]
    assert len(outputs)==1, "Unexpected Paddle output count"
    return outputs[0]

def rec_tensor(crop):
    # Paddle recognition BGR, height 48, minimum width 320; padding is zero
    # AFTER normalization, not black RGB. Bound unusually wide fixtures.
    h,w=crop.shape[:2]
    scaled=int(np.ceil(48*w/h))
    width=max(320,scaled)
    assert width<=1600
    resized=cv2.resize(crop,(scaled,48),interpolation=cv2.INTER_LINEAR)
    x=np.zeros((1,3,48,width),np.float32)
    x[0,:,:,:scaled]=(resized.astype(np.float32).transpose(2,0,1)/255.-.5)/.5
    return np.ascontiguousarray(x)

def det_tensor(image):
    # Standard bounded DB input, RGB channel order from model's DecodeImage
    # config selected by caller, resize to multiples of 32.
    h,w=image.shape[:2]
    scale=min(1.,960/max(h,w))
    h=max(32,int(round(h*scale/32)*32))
    w=max(32,int(round(w*scale/32)*32))
    x=cv2.resize(image,(w,h),interpolation=cv2.INTER_LINEAR).astype(np.float32)/255.
    x=(x-np.array([.485,.456,.406],np.float32))/np.array([.229,.224,.225],np.float32)
    return np.ascontiguousarray(x.transpose(2,0,1)[None],dtype=np.float32)

def decode(y, dictionary):
    assert y.ndim==3 and y.shape[0]==1 and y.shape[-1]==len(dictionary), (y.shape,len(dictionary))
    ids=y[0].argmax(axis=-1)
    return "".join(dictionary[int(v)] for i,v in enumerate(ids) if v and (i==0 or v!=ids[i-1]))

def fixture():
    board=Image.new("RGB",(1050,460),"white")
    draw=ImageDraw.Draw(board)
    font=ImageFont.truetype("DejaVuSans.ttf",54)
    texts=["6 ROWS","14 PRESS","45 SEC REST"]
    crops=[]
    for y,text in zip((50,180,310),texts):
        draw.text((60,y),text,font=font,fill="black")
        band=np.asarray(board.crop((0,y,1050,y+110)))
        yy,xx=np.where(band.min(axis=2)<128)
        crops.append(np.ascontiguousarray(band[max(0,yy.min()-8):yy.max()+9,max(0,xx.min()-8):xx.max()+9,::-1]))
    return np.asarray(board),texts,crops

def run(root,out):
    hashes=verify_weights(root)
    out.mkdir(parents=True,exist_ok=True)
    config=yaml.safe_load((root/MODELS["rec"]/"inference.yml").read_text(encoding="utf-8"))
    dictionary=[""]+config["PostProcess"]["character_dict"]
    # Paddle CTC decoder adds a space when enabled; avoid guessing by requiring
    # the expected alphabet/output dimension and exact native text control.
    if " " not in dictionary: dictionary.append(" ")
    (out/"dictionary.json").write_text(json.dumps(dictionary,ensure_ascii=False),encoding="utf-8")
    board,texts,crops=fixture()
    detconfig=yaml.safe_load((root/MODELS["det"]/"inference.yml").read_text(encoding="utf-8"))
    mode=next(x["DecodeImage"]["img_mode"] for x in detconfig["PreProcess"]["transform_ops"] if "DecodeImage" in x)
    assert mode in ("RGB","BGR"),mode
    if mode=="BGR": board=board[:,:,::-1].copy()
    # Two actual detector input shapes and three line crops. These are not
    # end-to-end browser OCR: DB polygons and crop generation are future gates.
    cases={"det":[("board",det_tensor(board),None),("narrow-board",det_tensor(board[:,0:650]),None)],
           "rec":[("line-"+str(i),rec_tensor(crop),ref) for i,(crop,ref) in enumerate(zip(crops,texts))]}
    manifest={"source_hashes":hashes,"models":{},"cases":[],"scope":"synthetic same-tensor parity; not browser image preprocessing or full-photo accuracy"}
    for key in ("det","rec"):
        path=convert(root,out,key)
        native=native_predictor(root,key)
        opts=ort.SessionOptions()
        opts.intra_op_num_threads=1
        opts.inter_op_num_threads=1
        session=ort.InferenceSession(str(path),sess_options=opts,providers=["CPUExecutionProvider"])
        assert len(session.get_inputs())==1 and len(session.get_outputs())==1
        manifest["models"][key]={"file":path.name,"bytes":path.stat().st_size,"sha256":sha(path),
                                  "input":session.get_inputs()[0].name,"output":session.get_outputs()[0].name}
        for name,x,reference in cases[key]:
            expected=native_run(native,x)
            actual=session.run(None,{session.get_inputs()[0].name:x})[0]
            assert expected.shape==actual.shape and np.isfinite(expected).all() and np.isfinite(actual).all()
            np.testing.assert_allclose(actual,expected,rtol=.003,atol=.003)
            text=decode(expected,dictionary) if key=="rec" else None
            if reference is not None:
                assert text.casefold()==reference.casefold(), (reference,text)
                assert decode(actual,dictionary)==text
            prefix=key+"-"+name
            x.astype("<f4").tofile(out/(prefix+".input.bin"))
            expected.astype("<f4").tofile(out/(prefix+".output.bin"))
            manifest["cases"].append(dict(name=prefix,model=key,input=prefix+".input.bin",output=prefix+".output.bin",
                input_shape=list(x.shape),output_shape=list(expected.shape),text=text,reference=reference,
                native_onnx_max_abs=float(np.max(np.abs(actual-expected)))))
            print("Native/ONNX parity",manifest["cases"][-1],flush=True)
        del native,session
    (out/"manifest.json").write_text(json.dumps(manifest,indent=2)+"\n",encoding="utf-8")
if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("--models",type=Path,required=True)
    p.add_argument("--out",type=Path,required=True)
    a=p.parse_args()
    run(a.models.resolve(),a.out.resolve())
