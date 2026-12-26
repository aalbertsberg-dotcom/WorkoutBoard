"""Experimental offline detector/recognizer; not imported by WorkSet or its build."""
import argparse
import hashlib
import importlib.metadata
import json
import os
import re
import time
import unicodedata
from pathlib import Path

os.environ.update(HF_HUB_OFFLINE="1", TRANSFORMERS_OFFLINE="1",
                  HF_HUB_DISABLE_TELEMETRY="1", PADDLE_PDX_DISABLE_MODEL_SOURCE_CHECK="True")
os.environ.setdefault("OMP_THREAD_LIMIT", "1")
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageOps
from prepare_models import verify_weights

def normalized(text):
    return " ".join(unicodedata.normalize("NFC", text).casefold().split())

def distance(a, b):
    row = list(range(len(b)+1))
    for i, x in enumerate(a, 1):
        next_row = [i]
        for j, y in enumerate(b, 1):
            next_row.append(min(row[j]+1, next_row[-1]+1, row[j-1]+(x != y)))
        row = next_row
    return row[-1]

def score(reference, text):
    a, b = normalized(reference), normalized(text)
    na, nb = (re.findall(r"\d+(?:[.,]\d+)?", s) for s in (a, b))
    return dict(chars=len(a), char_edits=distance(a,b), words=len(a.split()),
                word_edits=distance(a.split(),b.split()), numbers=len(na),
                number_edits=distance(na,nb), exact_numeric_sequence=na==nb)

def summary(rows):
    totals = {k: sum(r[k] for r in rows) for k in ("chars","char_edits","words","word_edits","numbers","number_edits")}
    return dict(**totals, CER=totals["char_edits"]/max(1,totals["chars"]),
                WER=totals["word_edits"]/max(1,totals["words"]),
                numeric_error_rate=totals["number_edits"]/max(1,totals["numbers"]),
                seconds=round(sum(r["seconds"] for r in rows),3), samples=len(rows))

def ordered_quad(poly, width, height):
    p = np.asarray(poly,dtype=np.float32)
    if p.shape != (4,2) or not np.isfinite(p).all():
        raise ValueError("Invalid detector polygon")
    p[:,0] = np.clip(p[:,0],0,width-1)
    p[:,1] = np.clip(p[:,1],0,height-1)
    # DB detector returns quadrilaterals. Canonicalize to clockwise from TL;
    # reject degenerate/ambiguous polygons rather than silently dropping text.
    p = p[np.argsort(np.arctan2(p[:,1]-p[:,1].mean(),p[:,0]-p[:,0].mean()))]
    p = np.roll(p,-int(np.argmin(p.sum(axis=1))),axis=0)
    if not cv2.isContourConvex(p) or abs(cv2.contourArea(p)) < 16:
        raise ValueError("Degenerate detector polygon")
    return p

def extract_line(image, quad, rectify):
    h,w = image.shape[:2]
    if not rectify:
        x0,y0 = np.floor(quad.min(axis=0)).astype(int)
        x1,y1 = np.ceil(quad.max(axis=0)).astype(int)
        return image[max(0,y0):min(h,y1+1),max(0,x0):min(w,x1+1)].copy()
    tl,tr,br,bl = quad
    ow = int(round(max(np.linalg.norm(tr-tl),np.linalg.norm(br-bl))))
    oh = int(round(max(np.linalg.norm(bl-tl),np.linalg.norm(br-tr))))
    if not 2 <= ow <= 2200 or not 2 <= oh <= 2200:
        raise ValueError("Invalid rectified dimensions")
    dst = np.array([[0,0],[ow-1,0],[ow-1,oh-1],[0,oh-1]],dtype=np.float32)
    return cv2.warpPerspective(image,cv2.getPerspectiveTransform(quad,dst),(ow,oh),
                               borderMode=cv2.BORDER_REPLICATE)

def arrange(items):
    # Fixed deterministic top-to-bottom / within-row left-to-right order.
    # No word or numeric repair, no reference-based candidate selection.
    rows = []
    for item in sorted(items,key=lambda v:(v["cy"],v["x0"])):
        group = next((g for g in rows if all(
            min(x["y1"],item["y1"])-max(x["y0"],item["y0"]) >=
            .55*min(x["y1"]-x["y0"],item["y1"]-item["y0"])
            for x in g)),None)
        if group is None:
            rows.append([item])
        else:
            group.append(item)
    rows.sort(key=lambda g:min(x["cy"] for x in g))
    return "\n".join(" ".join(x["text"] for x in sorted(g,key=lambda v:v["x0"]) if x["text"]) for g in rows).strip()

def payload(result):
    rows = list(result)
    if len(rows) != 1:
        raise RuntimeError("Unexpected Paddle result count")
    obj = rows[0].json
    return obj.get("res",obj)

def detect(image, detector):
    data = payload(detector.predict(input=image,batch_size=1))
    polys = data["dt_polys"]
    if len(polys)>160:
        raise RuntimeError("Too many detected lines")
    return [ordered_quad(poly,image.shape[1],image.shape[0]) for poly in polys]

def recognize(image, boxes, recognizer, rectify):
    items = []
    for quad in boxes:
        result = payload(recognizer.predict(input=extract_line(image,quad,rectify),batch_size=1))
        x0,y0=map(float,quad.min(axis=0))
        x1,y1=map(float,quad.max(axis=0))
        items.append(dict(text=str(result["rec_text"]),confidence=float(result["rec_score"]),
                          quad=quad.tolist(),x0=x0,y0=y0,x1=x1,y1=y1,cy=(y0+y1)/2))
    return arrange(items),items

def load_image(path):
    with Image.open(path) as im:
        return ImageOps.exif_transpose(im).convert("RGB")

def bgr(image):
    image=image.copy()
    image.thumbnail((2200,2200))
    return np.asarray(image)[:,:,::-1].copy()

def manual_region(image, box):
    if len(box)!=4 or not(0<=box[0]<box[2]<=1 and 0<=box[1]<box[3]<=1):
        raise ValueError("Invalid normalized region")
    return image.crop(tuple(round(v*n) for v,n in zip(box,(image.width,image.height,image.width,image.height))))

def corpus(manifest):
    root=manifest.resolve().parent
    spec=json.loads(manifest.read_text(encoding="utf-8"))
    for sample in spec["samples"]:
        path=(root/sample["file"]).resolve()
        if not path.is_relative_to(root) or hashlib.sha256(path.read_bytes()).hexdigest()!=sample["sha256"]:
            raise ValueError("Source path/hash mismatch")
        image=load_image(path)
        ref="\n".join(line["text"] for line in sample["lines"])
        yield sample["id"],image,manual_region(image,sample["region"]),ref

def synthetic():
    # Independent test-only printed sample, not a substitute for private handwriting.
    image=Image.new("RGB",(1050,460),"white")
    draw=ImageDraw.Draw(image)
    font=ImageFont.truetype("DejaVuSans.ttf",54)
    ref="6 ROWS\n14 PRESS\n45 SEC REST"
    for y,line in zip((50,180,310),ref.splitlines()):
        draw.text((60,y),line,font=font,fill="black")
    yield "synthetic-printed",image,image,ref

def run(args):
    hashes=verify_weights(args.models)
    # These are native Python experiment sizes, not converted web assets.
    asset_bytes={name: {file: (args.models/name/file).stat().st_size for file in files} for name,files in hashes.items()}
    from paddleocr import TextDetection,TextRecognition
    start=time.perf_counter()
    # Explicit bounded detector resize and one CPU thread match the intended
    # low-resource experiment. Keep model-defined DB score thresholds.
    detector=TextDetection(model_name="PP-OCRv5_mobile_det",model_dir=str(args.models/"PP-OCRv5_mobile_det"),device="cpu",cpu_threads=1,limit_side_len=960,limit_type="max")
    recognizer=TextRecognition(model_name="en_PP-OCRv5_mobile_rec",model_dir=str(args.models/"en_PP-OCRv5_mobile_rec"),device="cpu",cpu_threads=1)
    init=time.perf_counter()-start
    rows=[]
    recognition_probe=[]
    for sample,full,region,reference in synthetic() if args.synthetic else corpus(args.manifest):
        if args.synthetic:
            # Independent recognition-only control, on the existing printed
            # fixture. Use ink bounds within each band; no expected text is
            # passed to inference. Report even if detector returns zero boxes.
            raster=bgr(full)
            for index,ref in enumerate(reference.splitlines()):
                band=raster[index*140:(index+1)*140]
                yy,xx=np.where(np.min(band,axis=2)<128)
                if not len(xx):
                    raise RuntimeError("Empty synthetic line")
                crop=band[max(0,int(yy.min())-8):min(len(band),int(yy.max())+9),max(0,int(xx.min())-8):min(band.shape[1],int(xx.max())+9)].copy()
                result=payload(recognizer.predict(input=crop,batch_size=1))
                recognition_probe.append(dict(reference=ref,text=str(result["rec_text"]),confidence=float(result["rec_score"]),**score(ref,str(result["rec_text"]))))
            print("Synthetic recognition-only control:",json.dumps(recognition_probe))
        for region_name,source in (("full-photo-target",full),("manual-region-target",region)):
            image=bgr(source)
            t=time.perf_counter()
            boxes=detect(image,detector)
            detection_seconds=time.perf_counter()-t
            for rectify in (False,True):
                t=time.perf_counter()
                text,items=recognize(image,boxes,recognizer,rectify)
                elapsed=time.perf_counter()-t+detection_seconds
                rows.append(dict(sample=sample,variant=region_name+("-rectified" if rectify else "-axis"),
                                 reference=reference,text=text,lines=items,detected_boxes=len(boxes),
                                 detection_seconds=round(detection_seconds,4),seconds=round(elapsed,4),
                                 **score(reference,text)))
    if not rows:
        raise RuntimeError("Empty corpus")
    report=dict(engine="PaddleOCR "+importlib.metadata.version("paddleocr"),model_hashes=hashes,
                model_init_seconds=round(init,3),rows=rows,
                notes="Diagnostic only. Full-photo target scores count unrelated writing as insertions. Human-selected regions are not auto-crop. All variants reported separately; reference never passed to inference.",
                summary={v:summary([r for r in rows if r["variant"]==v]) for v in sorted({r["variant"] for r in rows})})
    report["asset_bytes"]=asset_bytes
    report["total_model_asset_bytes"]=sum(sum(files.values()) for files in asset_bytes.values())
    report["weight_bytes"]=sum(files["inference.pdiparams"] for files in asset_bytes.values())
    try:
        import resource
        import sys
        # Linux reports KiB; macOS reports bytes. Windows has no resource.
        report["peak_process_rss_bytes"]=int(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss)*(1 if sys.platform=="darwin" else 1024)
    except ImportError:
        import psutil
        report["peak_process_rss_bytes"]=getattr(psutil.Process().memory_info(),"peak_wset",None)
    print(json.dumps({key:report[key] for key in ("weight_bytes","total_model_asset_bytes","peak_process_rss_bytes","model_init_seconds")},indent=2))
    if args.synthetic:
        report["recognition_only_probe"]=recognition_probe
        print("Synthetic detector and recognition details:",json.dumps([dict(variant=r["variant"],detected_boxes=r["detected_boxes"],text=r["text"],lines=r["lines"]) for r in rows]))
    args.out.write_text(json.dumps(report,indent=2,ensure_ascii=False)+"\n",encoding="utf-8")
    print(json.dumps(report["summary"],indent=2))
    if args.synthetic:
        assert len(rows)==4
        assert len(recognition_probe)==3 and all(r["exact_numeric_sequence"] and r["char_edits"]==0 for r in recognition_probe), "Synthetic recognition-only control failed"
        assert all(r["exact_numeric_sequence"] and r["char_edits"]==0 for r in rows), "Synthetic printed detection/recognition failed"

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--models",type=Path,required=True)
    source=parser.add_mutually_exclusive_group(required=True)
    source.add_argument("--manifest",type=Path)
    source.add_argument("--synthetic",action="store_true")
    parser.add_argument("--out",type=Path,required=True)
    run(parser.parse_args())
if __name__=="__main__":
    main()
