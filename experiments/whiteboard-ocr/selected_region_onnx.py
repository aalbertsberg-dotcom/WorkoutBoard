"""Isolated selected-region OCR using the pinned converted Paddle models.

No app imports, model downloads, semantic repair or private data upload.
CPU reference implementation before a browser/WebView port. The detector uses
DB contours, confidence, polygon expansion and source-coordinate mapping;
the native Paddle high-level detector is the independent comparison.
"""
import argparse
import hashlib
import json
import subprocess
import tempfile
import time
from pathlib import Path

from board_benchmark import (arrange, bgr, corpus, distance, extract_line,
                             normalized, ordered_quad, score, synthetic)
from export_onnx_probe import det_tensor, rec_tensor
from prepare_models import verify_weights
import cv2
import numpy as np
import onnxruntime as ort
import pyclipper
import yaml

MAX_LINES = 160
MAX_CANDIDATES = 1000

class ScanCancelled(RuntimeError):
    pass

def checkpoint(cancel, deadline):
    if cancel() or time.monotonic() >= deadline:
        raise ScanCancelled("Scan cancelled or timed out; discard partial result")

def box_score(prob, quad):
    h, w = prob.shape
    x0, y0 = np.maximum(np.floor(quad.min(axis=0)).astype(int), 0)
    x1, y1 = np.minimum(np.ceil(quad.max(axis=0)).astype(int), (w-1,h-1))
    mask = np.zeros((y1-y0+1,x1-x0+1), dtype=np.uint8)
    cv2.fillPoly(mask, [np.rint(quad-[x0,y0]).astype(np.int32)], 1)
    return float(cv2.mean(prob[y0:y1+1,x0:x1+1], mask)[0])

def expand(quad, ratio):
    perimeter = cv2.arcLength(quad, True)
    area = abs(cv2.contourArea(quad))
    if not perimeter or not area:
        return None
    # DB unclip: area * ratio / perimeter. Integer fixed point retains
    # subpixel precision in the polygon-offset library.
    scale = 1024
    offset = pyclipper.PyclipperOffset()
    offset.AddPath(np.rint(quad*scale).astype(int).tolist(),
                   pyclipper.JT_ROUND, pyclipper.ET_CLOSEDPOLYGON)
    paths = offset.Execute(area*ratio/perimeter*scale)
    if len(paths) != 1:
        return None
    return np.asarray(paths[0], np.float32)/scale

def db_boxes(prob, image_shape, *, thresh, box_thresh, unclip_ratio):
    if prob.ndim != 2 or not np.isfinite(prob).all():
        raise ValueError("Invalid DB probability map")
    if prob.min() < -0.001 or prob.max() > 1.001:
        raise ValueError("DB output is not a probability map")
    ph,pw = prob.shape
    h,w = image_shape[:2]
    contours,_ = cv2.findContours((prob > thresh).astype(np.uint8),
                                 cv2.RETR_LIST, cv2.CHAIN_APPROX_SIMPLE)
    if len(contours)>MAX_CANDIDATES:
        raise RuntimeError("Detector candidate limit exceeded; select smaller region")
    boxes=[]
    for contour in contours:
        rect=cv2.minAreaRect(contour)
        if min(rect[1])<3:
            continue
        quad=cv2.boxPoints(rect)
        confidence=box_score(prob,quad)
        if confidence<box_thresh:
            continue
        enlarged=expand(quad,unclip_ratio)
        if enlarged is None:
            continue
        rect=cv2.minAreaRect(enlarged)
        if min(rect[1])<5:
            continue
        source=cv2.boxPoints(rect)*np.array([w/pw,h/ph],np.float32)
        try:
            source=ordered_quad(np.rint(source),w,h)
        except ValueError:
            continue
        boxes.append((source,confidence))
        if len(boxes)>MAX_LINES:
            raise RuntimeError("Detected line limit exceeded; select smaller region")
    return boxes

def decode(data, dictionary):
    if data.ndim!=3 or data.shape[0]!=1 or data.shape[-1]!=len(dictionary) or not np.isfinite(data).all():
        raise ValueError("Invalid CTC output")
    ids=data[0].argmax(axis=-1)
    chars=[]; confidences=[]; prev=-1
    for t,idx in enumerate(ids):
        idx=int(idx)
        if idx and idx!=prev:
            chars.append(dictionary[idx])
            confidences.append(float(data[0,t,idx]))
        prev=idx
    return "".join(chars),float(np.mean(confidences)) if confidences else 0.

def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def settings(root):
    cfg=yaml.safe_load((root/"PP-OCRv5_mobile_det"/"inference.yml").read_text())
    mode=next(x["DecodeImage"]["img_mode"] for x in cfg["PreProcess"]["transform_ops"] if "DecodeImage" in x)
    if mode not in ("RGB","BGR"):
        raise ValueError("Unsupported detector channel order")
    post=cfg["PostProcess"]
    if post["name"]!="DBPostProcess" or post.get("box_type","quad")!="quad" or post.get("use_dilation",False) or post.get("score_mode","fast")!="fast":
        raise ValueError("Unsupported DB configuration")
    params={k:float(post[k]) for k in ("thresh","box_thresh","unclip_ratio")}
    rec=yaml.safe_load((root/"en_PP-OCRv5_mobile_rec"/"inference.yml").read_text())
    dictionary=[""]+rec["PostProcess"]["character_dict"]
    if " " not in dictionary:
        dictionary.append(" ")
    return mode,params,dictionary

class SelectedRegionOCR:
    def __init__(self, models, converted):
        hashes=verify_weights(models)
        self.mode,self.params,self.dictionary=settings(models)
        manifest=json.loads((converted/"manifest.json").read_text())
        if manifest["source_hashes"]!=hashes:
            raise ValueError("Converted model source mismatch")
        if json.loads((converted/"dictionary.json").read_text())!=self.dictionary:
            raise ValueError("Dictionary mismatch")
        self.models={}
        for key in ("det","rec"):
            item=manifest["models"][key]
            path=converted/(key+".onnx")
            if item["file"]!=path.name or path.stat().st_size!=item["bytes"] or digest(path)!=item["sha256"]:
                raise ValueError("Converted asset mismatch")
            opts=ort.SessionOptions()
            opts.intra_op_num_threads=1
            opts.inter_op_num_threads=1
            session=ort.InferenceSession(str(path),sess_options=opts,providers=["CPUExecutionProvider"])
            if [x.name for x in session.get_inputs()]!=[item["input"]] or [x.name for x in session.get_outputs()]!=[item["output"]]:
                raise ValueError("Converted model I/O mismatch")
            self.models[key]=(session,item)

    def infer(self,key,x):
        session,meta=self.models[key]
        return session.run([meta["output"]],{meta["input"]:x})[0]

    def scan(self,image,*,cancel=lambda:False,timeout=60):
        if image.ndim!=3 or image.shape[2]!=3 or image.dtype!=np.uint8 or not 1<=min(image.shape[:2])<=max(image.shape[:2])<=2200:
            raise ValueError("Expected bounded uint8 BGR region")
        deadline=time.monotonic()+timeout
        checkpoint(cancel,deadline)
        t=time.perf_counter()
        raster=image if self.mode=="BGR" else image[:,:,::-1].copy()
        pred=self.infer("det",det_tensor(raster))
        checkpoint(cancel,deadline)
        if pred.ndim!=4 or pred.shape[:2]!=(1,1):
            raise ValueError("Unexpected detector output shape")
        boxes=db_boxes(pred[0,0],image.shape,**self.params)
        det_seconds=time.perf_counter()-t
        lines=[]
        for quad,det_confidence in boxes:
            checkpoint(cancel,deadline)
            crop=extract_line(image,quad,False)
            h,w=crop.shape[:2]
            if h<2 or w<2 or int(np.ceil(48*w/h))>1600:
                raise ValueError("Unsupported text line dimensions; select smaller region")
            text,confidence=decode(self.infer("rec",rec_tensor(crop)),self.dictionary)
            checkpoint(cancel,deadline)
            x0,y0=map(float,quad.min(axis=0))
            x1,y1=map(float,quad.max(axis=0))
            lines.append(dict(text=text,confidence=confidence,detector_confidence=det_confidence,
                              quad=quad.tolist(),x0=x0,y0=y0,x1=x1,y1=y1,cy=(y0+y1)/2))
        checkpoint(cancel,deadline)
        return dict(text=arrange(lines),lines=lines,detected_boxes=len(boxes),
                    detection_seconds=det_seconds,seconds=time.perf_counter()-t,
                    requires_review=True)

def iou(a,b):
    a=np.asarray(a,np.float32)
    b=np.asarray(b,np.float32)
    intersection,_=cv2.intersectConvexConvex(a,b)
    union=abs(cv2.contourArea(a))+abs(cv2.contourArea(b))-intersection
    return float(intersection/union) if union else 0.

def compare_boxes(actual,native):
    # One-to-one greedy highest-overlap matching. Count unmatched boxes as
    # failures; do not allow one large rectangle to match multiple lines.
    pairs=sorted(((iou(a["quad"],b),i,j) for i,a in enumerate(actual)
                  for j,b in enumerate(native)),reverse=True)
    left=set();right=set();matches=[]
    for overlap,i,j in pairs:
        if i in left or j in right or overlap<.75:
            continue
        left.add(i);right.add(j);matches.append(overlap)
    return dict(actual=len(actual),native=len(native),matched=len(matches),
                min_iou=min(matches,default=0.),all_matched=len(matches)==len(actual)==len(native))

def metrics(reference,text):
    a=[normalized(line) for line in reference.splitlines() if normalized(line)]
    b=[normalized(line) for line in text.splitlines() if normalized(line)]
    return dict(**score(reference,text),reference_lines=len(a),output_lines=len(b),
                line_edits=distance(a,b),line_count_delta=len(b)-len(a))

def aggregate(items):
    keys=("chars","char_edits","words","word_edits","numbers","number_edits",
          "reference_lines","output_lines","line_edits")
    totals={key:sum(row[key] for row in items) for key in keys}
    return dict(**totals,samples=len(items),
                CER=totals["char_edits"]/totals["chars"] if totals["chars"] else None,
                WER=totals["word_edits"]/totals["words"] if totals["words"] else None,
                numeric_error_rate=totals["number_edits"]/totals["numbers"] if totals["numbers"] else None,
                line_error_rate=totals["line_edits"]/totals["reference_lines"] if totals["reference_lines"] else None)

def extra_synthetic():
    from PIL import Image,ImageDraw,ImageFont
    full=Image.new("RGB",(1400,760),"#ececec")
    draw=ImageDraw.Draw(full)
    font=ImageFont.truetype("DejaVuSans.ttf",52)
    draw.text((10,10),"UNRELATED 999",font=font,fill="black")
    region=(120,130,1280,680)
    draw.rectangle(region,fill="white")
    ref="12 LUNGES\n8 ROWS\n30 SEC REST"
    for y,line,color in zip((175,330,490),ref.splitlines(),("#002050","#682020","#202020")):
        draw.text((180,y),line,font=font,fill=color)
    yield "synthetic-color-region",full,full.crop(region),ref

def tesseract(exe,image):
    with tempfile.TemporaryDirectory() as tmp:
        path=Path(tmp)/"region.png"
        if not cv2.imwrite(str(path),image):
            raise RuntimeError("Cannot write local temporary region")
        result=subprocess.run([exe,str(path),"stdout","-l","eng","--psm","6"],
                              capture_output=True,text=True,check=True,timeout=60)
        return result.stdout.strip()

def run(args):
    engine=SelectedRegionOCR(args.models,args.converted)
    from paddleocr import TextDetection,TextRecognition
    native=TextDetection(model_name="PP-OCRv5_mobile_det",model_dir=str(args.models/"PP-OCRv5_mobile_det"),
                         device="cpu",cpu_threads=1,limit_side_len=960,limit_type="max",**engine.params)
    recognizer=TextRecognition(model_name="en_PP-OCRv5_mobile_rec",model_dir=str(args.models/"en_PP-OCRv5_mobile_rec"),
                               device="cpu",cpu_threads=1)
    from board_benchmark import detect,recognize
    source=list(synthetic())+list(extra_synthetic()) if args.synthetic else corpus(args.manifest)
    rows=[]
    for ident,_,region,reference in source:
        image=bgr(region)
        actual=engine.scan(image)
        native_boxes=detect(image,native)
        native_text,_=recognize(image,native_boxes,recognizer,False)
        row=dict(sample=ident,reference=reference,**actual,
                 metrics=metrics(reference,actual["text"]),
                 native_text=native_text,native_metrics=metrics(reference,native_text),
                 geometry=compare_boxes(actual["lines"],native_boxes))
        if args.tesseract:
            baseline=tesseract(args.tesseract,image)
            row["desktop_tesseract"]=dict(text=baseline,metrics=metrics(reference,baseline))
        rows.append(row)
    if not rows:
        raise ValueError("Empty benchmark")
    report=dict(scope="Selected-region ONNX CPU image-to-text; no browser, handwriting or release claim",
                synthetic=args.synthetic,rows=rows,
                summary={"onnx":aggregate([r["metrics"] for r in rows]),
                         "native":aggregate([r["native_metrics"] for r in rows])})
    if args.tesseract:
        report["summary"]["desktop_tesseract"]=aggregate([r["desktop_tesseract"]["metrics"] for r in rows])
    args.out.write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    # Private report remains local; no sample text printed to logs.
    if args.synthetic:
        for row in rows:
            assert row["geometry"]["all_matched"],row["geometry"]
            assert row["metrics"]["char_edits"]==0 and row["metrics"]["line_edits"]==0 and row["metrics"]["exact_numeric_sequence"],row["metrics"]
            assert normalized(row["text"])==normalized(row["native_text"])
        try:
            engine.scan(bgr(next(synthetic())[2]),cancel=lambda:True)
        except ScanCancelled:
            pass
        else:
            raise AssertionError("Cancellation failed")
    print("Completed",len(rows),"selected-region comparisons; synthetic:",args.synthetic)

if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("--models",type=Path,required=True)
    p.add_argument("--converted",type=Path,required=True)
    src=p.add_mutually_exclusive_group(required=True)
    src.add_argument("--synthetic",action="store_true")
    src.add_argument("--manifest",type=Path)
    p.add_argument("--out",type=Path,required=True)
    p.add_argument("--tesseract",help="Optional local desktop executable, diagnostic only")
    run(p.parse_args())
