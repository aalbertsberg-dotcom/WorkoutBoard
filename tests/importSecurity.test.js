import test from 'node:test'
import assert from 'node:assert/strict'
import {privateIp,validateUrl,fetchPublicProgramPage} from '../netlify/functions/import-program.mjs'

const publicDns=async()=>[{address:'8.8.8.8',family:4}]
const html=body=>new Response(body,{status:200,headers:{'content-type':'text/html'}})

test('program importer rejects private, reserved and metadata IP addresses',()=>{
  for(const address of ['127.0.0.1','10.0.1.2','172.31.5.1','192.168.1.20',
    '169.254.169.254','100.100.100.100','0.0.0.0','198.18.1.1',
    '192.0.2.1','203.0.113.7','224.0.0.1','::1','fe80::1','fc00::1',
    '::ffff:10.0.0.1','2001:db8::1']){
    assert.equal(privateIp(address),true,address)
  }
  for(const address of ['8.8.8.8','1.1.1.1','2606:4700:4700::1111']){
    assert.equal(privateIp(address),false,address)
  }
})
test('importer URL validation blocks private DNS, dangerous schemes and credential URLs',async()=>{
  const blocked=[
    'http://localhost/','http://printer.local/','http://x.lan/',
    'http://127.0.0.1:80/', 'http://169.254.169.254/latest/meta-data/',
    'http://example.com:8080/', 'file:///etc/passwd',
    'https://user:pass@example.com/'
  ]
  for(const url of blocked)
    await assert.rejects(validateUrl(url,{lookupImpl:publicDns}),undefined,url)
  await assert.rejects(validateUrl('https://example.com/',{
    lookupImpl:async()=>[{address:'1.1.1.1'},{address:'10.0.0.2'}]
  }),/Private\/internal/)
  const accepted=await validateUrl('https://example.com/sample',{lookupImpl:publicDns})
  assert.equal(accepted.hostname,'example.com')
})
test('importer follows public redirects but validates each hop',async()=>{
  const visited=[]
  const fetchImpl=async(url,options)=>{
    visited.push({url:String(url),redirect:options.redirect})
    if(url.pathname==='/start')return new Response(null,{
      status:302,headers:{location:'https://example.org/workout'}
    })
    return html('<html><title>Workout Plan</title><p>3 sets of 5 reps</p></html>')
  }
  const result=await fetchPublicProgramPage('https://example.com/start',{fetchImpl,lookupImpl:publicDns})
  assert.equal(result.url.href,'https://example.org/workout')
  assert.match(result.html,/3 sets of 5 reps/)
  assert.deepEqual(visited.map(x=>x.redirect),['manual','manual'])
})
test('private redirect target never gets fetched',async()=>{
  const visited=[]
  const fetchImpl=async url=>{
    visited.push(String(url))
    return new Response(null,{status:302,headers:{location:'http://169.254.169.254/latest/meta-data/'}})
  }
  await assert.rejects(fetchPublicProgramPage('https://example.com/redirect',{
    fetchImpl,lookupImpl:publicDns
  }),/Private\/internal/)
  assert.equal(visited.length,1)
})
test('too many redirects or oversized responses are rejected',async()=>{
  await assert.rejects(fetchPublicProgramPage('https://example.com/a',{
    fetchImpl:async()=>new Response(null,{status:302,headers:{location:'/a'}}),
    lookupImpl:publicDns,maxRedirects:2
  }),/Too many redirects/)
  await assert.rejects(fetchPublicProgramPage('https://example.com/a',{
    fetchImpl:async()=>new Response('x'.repeat(1500001),{
      headers:{'content-type':'text/html'}
    }),lookupImpl:publicDns
  }),/too large/)
})
