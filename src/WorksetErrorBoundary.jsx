import {Component} from 'react'
import {recordDiagnostic,downloadDiagnostics} from './diagnostics.js'
import {readOfflineSession,isOfflineError} from './offline.js'
import {readDurableRecoveryRecords} from './durableStore.js'
import {buildLocalRecovery} from './localRecovery.js'
import {supabase} from './supabase'

// An unexpected screen error must not strand users on a blank page.
export default class WorksetErrorBoundary extends Component {
  constructor(props){super(props);this.state={error:null,recoveryBusy:false,recoveryStatus:''}}
  static getDerivedStateFromError(error){return {error}}
  componentDidCatch(error,info){
    recordDiagnostic('app-render',error?.name)
    console.error('WorkSet screen failed',error,info?.componentStack)
  }
  exportRecovery=async()=>{
    if(this.state.recoveryBusy)return
    this.setState({recoveryBusy:true,recoveryStatus:''})
    try{
      const owner=readOfflineSession()?.user?.id
      if(!owner)throw Error('No active account could be identified. Reload and sign in before exporting. Saved data was not removed.')
      // Confirm online identity when possible. For an offline crash use only
      // the current account's existing offline session, never another owner.
      if(navigator.onLine!==false){
        const {data,error}=await supabase.auth.getUser()
        if(error&&!isOfflineError(error))throw Error('Sign in again before exporting recovery data.')
        if(!error&&data?.user?.id!==owner)throw Error('Account changed. Reload and sign in before exporting.')
      }
      const durableRecords=await readDurableRecoveryRecords(owner)
      if(readOfflineSession()?.user?.id!==owner)throw Error('Account changed. No recovery file was exported.')
      const data=buildLocalRecovery({owner,storage:localStorage,durableRecords})
      const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'})
      const url=URL.createObjectURL(blob)
      const link=document.createElement('a')
      link.href=url;link.download='WorkSet-local-recovery-'+new Date().toISOString().slice(0,10)+'.json'
      document.body.appendChild(link);link.click();link.remove()
      setTimeout(()=>URL.revokeObjectURL(url),3000)
      this.setState({recoveryStatus:'Recovery copy prepared for your account. Keep it private.'})
    }catch(error){recordDiagnostic('app-render',error?.name);this.setState({recoveryStatus:error?.message||'Recovery export failed. Saved data was not removed.'})}
    finally{this.setState({recoveryBusy:false})}
  }
  render(){
    if(!this.state.error)return this.props.children
    return <main className="workset-crash-screen" role="alert">
      <h1>WorkSet encountered an error</h1>
      <p>This is a screen error, not an app update. Reloading does not intentionally delete saved workouts or pending offline changes.</p>
      <button type="button" onClick={()=>window.location.reload()}>Reload WorkSet</button>
      <button type="button" className="secondary-action" onClick={downloadDiagnostics}>Export error diagnostics (no workout data)</button>
      <button type="button" className="secondary-action" disabled={this.state.recoveryBusy} onClick={this.exportRecovery}>{this.state.recoveryBusy?"Preparing recovery…":"Export local recovery copy"}</button>
      {this.state.recoveryStatus&&<p role="status">{this.state.recoveryStatus}</p>}
      <small>Only your identified account is included. Older drafts without a recorded owner are preserved on this device but excluded from the export.</small>
      <small>If the issue repeats, keep the recovery file and report what you were doing. This file contains personal workout data; keep it private.</small>
    </main>
  }
}

// A messaging render error should not force a reload or abandon a workout.
export class ScreenErrorBoundary extends Component{
 constructor(props){super(props);this.state={error:null,retry:0}}
 static getDerivedStateFromError(error){return {error}}
 componentDidCatch(error,info){recordDiagnostic('screen-render',error?.name);console.error('WorkSet '+this.props.label+' screen failed',error,info?.componentStack)}
 render(){
  if(this.state.error)return <section className="simple-card" role="alert"><h3>{this.props.label} couldn't open</h3><p>Your saved workouts are unchanged. Try this screen again or return to Me.</p><button type="button" className="primary-action" onClick={()=>this.setState(v=>({error:null,retry:v.retry+1}))}>Try again</button><button type="button" className="secondary-action" onClick={this.props.onExit}>Return to Me</button></section>
  return <div key={this.state.retry} className="workset-screen-content">{this.props.children}</div>
 }
}
