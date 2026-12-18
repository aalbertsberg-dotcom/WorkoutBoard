import React,{useState} from 'react'
import {createRoot} from 'react-dom/client'
import NutritionPage from '../../src/NutritionPage.jsx'
import {setOfflineSyncOwner} from '../../src/offline.js'
import '../../src/styles.css'

const session={user:{id:'00000000-0000-4000-8000-000000000087',email:'nutrition@example.test'}}
function Fixture(){
 const [id,setId]=useState(session.user.id)
 setOfflineSyncOwner(id)
 return <>{new URLSearchParams(location.search).has('accounts')&&<button onClick={()=>setId(v=>v===session.user.id?'00000000-0000-4000-8000-000000000088':session.user.id)}>Switch nutrition account</button>}
 <NutritionPage session={{user:{...session.user,id}}} onBack={()=>{window.location.hash='back'}}/></>
}
createRoot(document.getElementById('root')).render(<Fixture/>)
