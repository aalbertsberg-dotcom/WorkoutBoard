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
    # Independent public multi-column fixture: heading, two workout columns,
    # and a circled result. Explicit region selections do not include the
    # circle outline or shared heading; the heading remains in source pixels.
    from PIL import Image, ImageDraw, ImageFont
    board=Image.new("RGB",(1200,760),"white")
    draw=ImageDraw.Draw(board)
    font=ImageFont.truetype("DejaVuSans.ttf",48)
    draw.text((180,30),"TRAINING RESULTS",font=font,fill="black")
    draw.line((600,125,600,520),fill="black",width=4)
    regions=[]
    for ident,x,ref in [("left",60,"12 ROWS\n8 PRESS\n30 SEC REST"),("right",650,"10 SQUATS\n6 ROWS\n20 SEC REST")]:
        for y,line in zip((175,305,435),ref.splitlines()):
            draw.text((x+25,y),line,font=font,fill="black")
        regions.append(dict(id=ident,x0=x,y0=125,x1=x+490,y1=530,reference=ref,kind="column"))
    draw.ellipse((480,570,690,745),outline="black",width=6)
    big=ImageFont.truetype("DejaVuSans.ttf",95)
    draw.text((550,590),"7",font=big,fill="black")
    regions.append(dict(id="result",x0=535,y0=580,x1=630,y1=710,reference="7",kind="annotation"))
    for region in regions:
        if region["kind"]=="column":
            crop_image=bgr(board.crop(tuple(region[k] for k in ("x0","y0","x1","y1"))))
            native_boxes=detect(crop_image,native)
            region["native_boxes"]=[q.tolist() for q in native_boxes]
            assert len(native_boxes)==3
    np.ascontiguousarray(np.asarray(board)).tofile(out/"synthetic-multi-board.rgb.bin")
    (out/"multi-region-fixture.json").write_text(json.dumps(dict(width=1200,height=760,rgb="synthetic-multi-board.rgb.bin",regions=regions),indent=2)+"\n")
    (out/"scan-settings.json").write_text(json.dumps(dict(mode=engine.mode,params=engine.params),indent=2)+"\n")
    (out/"region-fixtures.json").write_text(json.dumps(dict(mode=engine.mode,params=engine.params,fixtures=fixtures),indent=2)+"\n")
if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("--models",type=Path,required=True)
    p.add_argument("--out",type=Path,required=True)
    a=p.parse_args()
    main(a.models,a.out)
