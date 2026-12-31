// Work only with characters and geometry emitted by the OCR engine.
// Never infer exercises, numbers, units, missing letters or wrapped words.
const clean=value=>typeof value==='string'?value.trim():''
const median=values=>{const sorted=[...values].sort((a,b)=>a-b);return sorted[Math.floor(sorted.length/2)]||1}
const signature=text=>clean(text).split(/\s+/).filter(Boolean).sort().join('\u0000')
const overlap=(a,b)=>Math.min(a.y1,b.y1)-Math.max(a.y0,b.y0)
export function orderBoardRead(data){
 const rawText=typeof data?.text==='string'?data.text:''
 const unchanged={text:rawText,rawText,ordered:false}
 if(!clean(rawText)||!Array.isArray(data?.blocks))return unchanged
 const lines=data.blocks.flatMap(block=>(block.paragraphs||[]).flatMap(paragraph=>paragraph.lines||[])).filter(line=>clean(line.text))
 if(lines.length<2||lines.length>120)return unchanged
 const boxes=lines.map(line=>({text:clean(line.text),...line.bbox}))
 if(boxes.some(box=>!['x0','x1','y0','y1'].every(key=>Number.isFinite(box[key]))||box.x1<=box.x0||box.y1<=box.y0))return unchanged
 // Guard against missing characters or blocks in structured output.
 if(signature(boxes.map(box=>box.text).join(' '))!==signature(rawText))return unchanged
 const typical=median(boxes.map(b=>b.y1-b.y0))
 const gapLimit=typical*3
 // Ambiguous columns: keep the original engine order instead of joining
 // different workouts, columns or rows. No semantic guessing.
 for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){
  const a=boxes[i],b=boxes[j],gap=Math.max(a.x0-b.x1,b.x0-a.x1)
  if(gap>gapLimit)return unchanged
 }
 const sorted=[...boxes].sort((a,b)=>(a.y0+a.y1)-(b.y0+b.y1)||a.x0-b.x0)
 const rows=[]
 for(const box of sorted){
  const last=rows.at(-1)
  const matches=last&&last.every(other=>overlap(other,box)>=.55*Math.min(other.y1-other.y0,box.y1-box.y0)&&Math.abs((other.y0+other.y1-box.y0-box.y1)/2)<=.45*typical)
  if(matches){
   // Two OCR lines occupying the same horizontal pixels are not reliable
   // fragments of one line; retain raw text in that case.
   if(last.some(other=>Math.min(other.x1,box.x1)-Math.max(other.x0,box.x0)>0))return unchanged
   last.push(box)
  }else rows.push([box])
 }
 const text=rows.map(row=>row.sort((a,b)=>a.x0-b.x0).map(box=>box.text).join(' ')).join('\n')
 if(signature(text)!==signature(rawText))return unchanged
 return {text,rawText,ordered:text!==clean(rawText)}
}
const count=value=>clean(value).replace(/\s/g,'').length
const confidence=value=>Number.isFinite(Number(value))?Math.max(0,Math.min(100,Number(value))):0
export function boardReadCandidate(data,method){
 return {...orderBoardRead(data),confidence:confidence(data?.confidence),method}
}
// Select one entire OCR result; do not merge conflicting digits, correct
// spelling from a dictionary or synthesize a higher-confidence transcript.
export function isFragmentedBoardRead(candidate){
 const lines=clean(candidate?.text).split(/\r?\n/).map(line=>line.trim()).filter(Boolean)
 if(lines.length<4)return false
 // A list of weights alone may be legitimate; numeric lines are not noise.
 const fragments=lines.filter(line=>!/[0-9]/.test(line)&&!/[A-Za-z]{3,}/.test(line)).length
 return fragments/lines.length>=.65
}
export function isUnreliableBoardRead(candidate){return candidate?.requiresReview===true||confidence(candidate?.confidence)<45||isFragmentedBoardRead(candidate)}
export function chooseBoardRead(first,second){
 if(!second||!count(second.text))return {selected:first,alternate:null}
 if(!count(first?.text))return {selected:second,alternate:null}
 const a=count(first.text),b=count(second.text)
 const firstBroken=isFragmentedBoardRead(first),secondBroken=isFragmentedBoardRead(second)
 const better=firstBroken!==secondBroken
  ? firstBroken&&b>=a*.5&&second.confidence>=first.confidence-15
  : (second.confidence>=first.confidence+8&&b>=a*.85)||(b>=a*1.15&&second.confidence>=first.confidence-5)
 const selected=better?second:first,other=better?first:second
 return {selected,alternate:clean(other.text)===clean(selected.text)?null:other}
}

// Aggregate confidence can hide an incorrect repetition or individual word.
// In enhanced mode, disagreement between independent whole-board reads is
// sufficient reason to attempt the bounded, independent line recognition.
// Compare recognized text in reading order, ignoring whitespace alone.
const comparableText=candidate=>clean(candidate?.text).replace(/\s+/g,' ')
export function needsBoardLineRead(selected,first,second,{enhanced=false}={}){
 if(!selected||!comparableText(selected)||selected.confidence<80||isFragmentedBoardRead(selected))return true
 return Boolean(enhanced&&second&&comparableText(first)!==comparableText(second))
}


// A preprocessing alternative must earn its selection. Do not select a
// longer, noisier reading just because it contains more characters.
export function choosePreparedBoardRead(current,candidate){
 if(!count(candidate?.text))return current
 if(!count(current?.text))return candidate
 const ratio=count(candidate.text)/count(current.text)
 const fewerFragments=isFragmentedBoardRead(current)&&!isFragmentedBoardRead(candidate)
 return ratio>=.75&&ratio<=1.35&&(candidate.confidence>=current.confidence+5||fewerFragments&&candidate.confidence>=current.confidence-3)?candidate:current
}
const numbers=value=>(clean(value?.text).match(/\d+/g)||[]).join('|')
// Independent passes can disagree even when their aggregate confidence is high.
// Flag this for explicit comparison; never vote digits into the transcription.
export function needsExplicitBoardReview(selected,reads){
 if(confidence(selected?.confidence)<60||isFragmentedBoardRead(selected))return true
 return reads.some(other=>other&&other!==selected&&count(other.text)>=count(selected.text)*.75&&other.confidence>=45&&numbers(other)!==numbers(selected))
}
