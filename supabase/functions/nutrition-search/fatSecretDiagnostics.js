// Provider error codes are safe to classify; raw messages can contain IPs or credentials.
// https://platform.fatsecret.com/docs/guides/error-codes
export function fatSecretFailure(code,httpStatus=0){
  const n=Number(code),status=Number(httpStatus)
  // A specific documented provider code takes precedence over HTTP status.
  if([2,3,4,5,6,7,8,9,13].includes(n))return 'authentication_failed'
  if(n===14||n===21)return 'access_denied'
  if(n===11||n===12)return 'rate_limited'
  if(n===24)return 'network_error'
  if(status===401)return 'authentication_failed'
  if(status===403)return 'access_denied'
  if(status===429)return 'rate_limited'
  if(status===408||status===504)return 'network_error'
  return 'unavailable'
}
export function fatSecretErrorCode(code){
  const n=Number(code)
  return Number.isInteger(n)&&n>=1&&n<=999?n:null
}

// The OAuth endpoint returns standard error identifiers, not search API codes.
// Accept only known values and never log error_description or arbitrary strings.
export function fatSecretTokenFailure(error,httpStatus=0){
  if(error==='invalid_client'||error==='invalid_grant')return 'authentication_failed'
  if(error==='invalid_scope'||error==='unauthorized_client')return 'access_denied'
  if(error==='temporarily_unavailable'||error==='server_error')return 'unavailable'
  return fatSecretFailure(null,httpStatus)
}
