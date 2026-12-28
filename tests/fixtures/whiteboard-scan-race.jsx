import React,{useState,useRef} from 'react'
import {createRoot} from 'react-dom/client'
import WhiteboardWorkoutStudio from '../../src/WhiteboardWorkoutStudio.jsx'
import '../../src/styles.css'
const session={user:{id:new URLSearchParams(location.search).get('owner')==='second'?'00000000-0000-4000-8000-000000000002':'00000000-0000-4000-8000-000000000001',email:'fixture@example.test',email_confirmed_at:'2026-01-01T00:00:00Z',is_anonymous:false}}
function Fixture(){
 const pending=useRef(null),[renders,setRenders]=useState(0)
 const [region,setRegion]=useState(null)
 const recognizePhoto=(file,options)=>new Promise((resolve,reject)=>{pending.current={resolve,reject};setRegion(options.crop)})
 return <main className="app">
 <button onClick={()=>setRenders(v=>v+1)}>Parent re-render</button>
 <button onClick={()=>pending.current?.resolve({text:'17 MIN EMOM\n13 WALL BALLS\n6 BOX JUMPS',confidence:91})}>Resolve OCR</button>
 <button onClick={()=>pending.current?.reject(Error('The OCR could not read this photo.'))}>Reject OCR</button>
 <button onClick={()=>pending.current?.resolve({text:'  ',confidence:0})}>Empty OCR</button>
 <button onClick={()=>pending.current?.resolve({text:'il\nit\nhi\ni\nif\n|',confidence:89})}>Fragmented OCR</button>
 <output aria-label="Scan region sent">{JSON.stringify(region)}</output>
 <output>Parent renders: {renders}</output>
 <WhiteboardWorkoutStudio session={session} onStart={()=>false} recognizePhoto={recognizePhoto}/>
 </main>
}
createRoot(document.getElementById('root')).render(<Fixture/>)
