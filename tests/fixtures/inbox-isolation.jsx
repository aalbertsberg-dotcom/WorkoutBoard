import React,{useState} from 'react'
import {createRoot} from 'react-dom/client'
import WorksetInbox from '../../src/WorksetInbox.jsx'
import '../../src/styles.css'
function Fixture(){
  const [id,setId]=useState('account-a')
  return <><button onClick={()=>setId(x=>x==='account-a'?'account-b':'account-a')}>Switch account</button>
    <WorksetInbox session={{user:{id}}} profile={{display_name:id}}/></>
}
createRoot(document.getElementById('root')).render(<Fixture/>)
