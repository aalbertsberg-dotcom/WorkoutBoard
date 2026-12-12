// Provider error codes are safe to classify; raw messages can contain IPs or credentials.
// https://platform.fatsecret.com/docs/guides/error-codes
export function fatSecretFailure(code,httpStatus=0){
  const n=Number(code),status=Number(httpStatus)
  if(n===13||status===401)return 'authentication_failed'
  if(n===14||n===21||status===403)return 'access_denied'
  if(n===11||n===12||status===429)return 'rate_limited'
  if(n===24||status===408||status===504)return 'network_error'
  return 'unavailable'
}
export function fatSecretErrorCode(code){
  const n=Number(code)
  return Number.isInteger(n)&&n>=1&&n<=999?n:null
}
