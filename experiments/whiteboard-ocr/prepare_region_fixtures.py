"""Generate public printed image fixtures and independent native/CPU oracles."""
import argparse
import json
from pathlib import Path
import numpy as np
from board_benchmark import bgr, synthetic, detect, recognize, extract_line
from export_onnx_probe import det_tensor, rec_tensor
from selected_region_onnx import SelectedRegionOCR, extra_synthetic, metrics

def main(models,out):
    engine=SelectedRegionOCR(models,out)
    from paddleocr import TextDetection, TextRecognition
    native=TextDetection(model_name="PP-OCRv5_mobile_det",model_dir=str(models/"PP-OCRv5_mobile_det"),
                         device="cpu",cpu_threads=1,limit_side_len=960,limit_type="max",**engine.params)
    rec=TextRecognition(model_name="en_PP-OCRv5_mobile_rec",model_dir=str(models/"en_PP-OCRv5_mobile_rec"),device="cpu",cpu_threads=1)
    fixtures=[]
    for name,_,region,reference in [*synthetic(),*extra_synthetic()]:
        image=bgr(region)
        actual=engine.scan(image)
        native_boxes=detect(image,native)
        native_text,_=recognize(image,native_boxes,rec,False)
        assert metrics(reference,native_text)["char_edits"]==0
        assert metrics(reference,actual["text"])["char_edits"]==0
        rgb=np.ascontiguousarray(image[:,:,::-1])
        rgb.tofile(out/(name+".rgb.bin"))
        tensor=det_tensor(image if engine.mode=="BGR" else rgb)
        tensor.astype("<f4").tofile(out/(name+".det-input.bin"))
        prob=engine.infer("det",tensor)
        prob.astype("<f4").tofile(out/(name+".det-output.bin"))
        lines=[]
        for i,line in enumerate(actual["lines"]):
            crop=extract_line(image,np.asarray(line["quad"],np.float32),False)
            r=rec_tensor(crop)
            filename=name+f".rec-{i}.bin"
            r.astype("<f4").tofile(out/filename)
            lines.append(dict(quad=line["quad"],text=line["text"],input=filename,shape=list(r.shape)))
        fixtures.append(dict(name=name,width=image.shape[1],height=image.shape[0],rgb=name+".rgb.bin",
                             detector_input=name+".det-input.bin",detector_shape=list(tensor.shape),
                             detector_output=name+".det-output.bin",detector_output_shape=list(prob.shape),
                             lines=lines,native_boxes=[q.tolist() for q in native_boxes],reference=reference))
    (out/"region-fixtures.json").write_text(json.dumps(dict(mode=engine.mode,params=engine.params,fixtures=fixtures),indent=2)+"\n")
if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("--models",type=Path,required=True)
    p.add_argument("--out",type=Path,required=True)
    a=p.parse_args()
    main(a.models,a.out)
