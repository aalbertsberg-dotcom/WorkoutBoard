import {validateAccountBackup} from './accountBackup.js';

// Self-contained encrypted JSON export. Nothing here modifies Supabase sessions,
// device caches, or the existing v2/v3 backup reader.
export const ENCRYPTED_BACKUP_FORMAT='WorkSet Encrypted Backup'
export const ENCRYPTED_BACKUP_VERSION=1
export const ENCRYPTED_BACKUP_ITERATIONS=600000
const label=new TextEncoder().encode('WorkSet training backup v1')

function webCrypto(){
  const provider=globalThis.crypto
  if(!provider?.subtle||!provider.getRandomValues)
    throw new Error('Encrypted backups require an up-to-date secure browser or Android WebView.')
  return provider
}
function passphrase(value,{creating=false}={}){
  if(typeof value!=='string'||!value)
    throw new Error('Enter the backup password.')
  if(creating&&(value.length<12||value.length>1024))
    throw new Error('Choose a backup password between 12 and 1024 characters.')
  return new TextEncoder().encode(value)
}
function base64(bytes){
  // Avoid spreading an entire backup into one call stack.
  let result=''
  for(let i=0;i<bytes.length;i+=32768)
    result+=String.fromCharCode(...bytes.subarray(i,i+32768))
  return btoa(result)
}
function fromBase64(value){
  if(typeof value!=='string'||value.length%4!==0||
    !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value))
    throw new Error('The encrypted backup file is invalid.')
  const raw=atob(value)
  return Uint8Array.from(raw,char=>char.charCodeAt(0))
}
async function deriveKey(provider,password,salt,iterations){
  const keyMaterial=await provider.subtle.importKey('raw',passphrase(password),
    'PBKDF2',false,['deriveKey'])
  return provider.subtle.deriveKey({
    name:'PBKDF2',salt,iterations,hash:'SHA-256'
  },keyMaterial,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}

export function isEncryptedAccountBackup(value){
  return value?.format===ENCRYPTED_BACKUP_FORMAT
}

export async function encryptAccountBackup(data,password){
  validateAccountBackup(data)
  passphrase(password,{creating:true})
  const provider=webCrypto()
  const salt=provider.getRandomValues(new Uint8Array(16))
  const iv=provider.getRandomValues(new Uint8Array(12))
  const key=await deriveKey(provider,password,salt,ENCRYPTED_BACKUP_ITERATIONS)
  const plaintext=new TextEncoder().encode(JSON.stringify(data))
  const encrypted=await provider.subtle.encrypt({
    name:'AES-GCM',iv,additionalData:label,tagLength:128
  },key,plaintext)
  return {
    format:ENCRYPTED_BACKUP_FORMAT,
    version:ENCRYPTED_BACKUP_VERSION,
    encryption:'AES-256-GCM',
    derivation:'PBKDF2-HMAC-SHA256',
    iterations:ENCRYPTED_BACKUP_ITERATIONS,
    salt:base64(salt),
    iv:base64(iv),
    payload:base64(new Uint8Array(encrypted))
  }
}

export async function openAccountBackup(value,password){
  if(!isEncryptedAccountBackup(value))
    return validateAccountBackup(value) // Legacy unencrypted v2/v3 still restores.
  if(value.version!==ENCRYPTED_BACKUP_VERSION||
    value.encryption!=='AES-256-GCM'||
    value.derivation!=='PBKDF2-HMAC-SHA256'||
    value.iterations!==ENCRYPTED_BACKUP_ITERATIONS)
    throw new Error('Unsupported encrypted backup format.')
  const salt=fromBase64(value.salt)
  const iv=fromBase64(value.iv)
  const ciphertext=fromBase64(value.payload)
  if(salt.length!==16||iv.length!==12||ciphertext.length<17)
    throw new Error('The encrypted backup file is invalid.')
  passphrase(password)
  const provider=webCrypto()
  const key=await deriveKey(provider,password,salt,value.iterations)
  let plaintext
  try{
    plaintext=await provider.subtle.decrypt({
      name:'AES-GCM',iv,additionalData:label,tagLength:128
    },key,ciphertext)
  }catch{
    throw new Error('Unable to unlock backup. Check the password and file integrity.')
  }
  try{
    return validateAccountBackup(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(plaintext)))
  }catch{
    throw new Error('Decrypted backup content is invalid. Nothing was restored.')
  }
}
