// Private progress photos: validation and names avoid leaking original filenames
// in storage paths. Server-side Storage rules enforce bucket size/type/ownership.
const formats={
  'image/jpeg':'.jpg',
  'image/png':'.png',
  'image/webp':'.webp'
}
const MAX_BYTES=10*1024*1024

export async function prepareProgressPhoto(file,userId,{
  uuid=()=>globalThis.crypto.randomUUID(),
  now=()=>Date.now()
}={}){
  const extension=formats[file?.type]
  if(!extension)throw new Error('Choose a JPEG, PNG or WebP photo.')
  if(!Number.isSafeInteger(file.size)||file.size<1||file.size>MAX_BYTES)
    throw new Error('Choose a photo smaller than 10 MB.')
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(userId)))
    throw new Error('Sign in before uploading a progress photo.')
  const signature=new Uint8Array(await file.slice(0,16).arrayBuffer())
  const jpeg=signature[0]===0xff&&signature[1]===0xd8&&signature[2]===0xff
  const png=[137,80,78,71,13,10,26,10].every((v,i)=>signature[i]===v)
  const webp=String.fromCharCode(...signature.subarray(0,4))==='RIFF'&&
    String.fromCharCode(...signature.subarray(8,12))==='WEBP'
  if(!(file.type==='image/jpeg'&&jpeg||
    file.type==='image/png'&&png||
    file.type==='image/webp'&&webp))
    throw new Error('The photo format does not match its file contents.')
  const name=uuid()
  if(!/^[0-9a-f-]{36}$/i.test(name))throw new Error('Could not generate a secure filename.')
  return {path:userId+'/'+now()+'-'+name+extension,contentType:file.type}
}
