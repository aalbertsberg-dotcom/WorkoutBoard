// Guest upgrade keeps the original Auth UUID, which also owns all workouts.
// Never use signUp to upgrade a guest, and never store their password.
export const guestOnboardingEnabled = flag => flag === 'true'
export const isGuestAccount = user => user?.is_anonymous === true
export const isVerifiedEmail = user => Boolean(user?.id && user.is_anonymous === false && user.email && user.email_confirmed_at)
export const canLinkGuestEmail = (owner,user) => Boolean(owner && user?.id === owner && isGuestAccount(user))
export const canSetGuestPassword = (owner,user) => Boolean(owner && user?.id === owner && isVerifiedEmail(user))
export const sameGuestOwner = (owner,user) => Boolean(owner && user?.id === owner)
export function signupNextStep(data,error){
 if(error?.code==='user_already_exists'||error?.code==='email_exists')return 'existing'
 if(error)return 'error'
 if(data?.session)return 'signed-in'
 // Some Auth configurations deliberately obscure existing-account responses.
 // Never claim that an email was sent just because the response succeeded.
 return 'check-email'
}

// Only explicit Auth error codes establish an email conflict; do not infer it
// from transport failures, throttling or a generic unsuccessful response.
export function guestConfirmationError(error){
 if(['email_exists','user_already_exists'].includes(error?.code))return 'This email is already registered. Use a different email to keep your guest workouts. Do not sign out of this guest account.'
 if(['over_email_send_rate_limit','over_request_rate_limit'].includes(error?.code)||error?.status===429)return 'Too many requests. Wait a minute before trying again, and check your junk folder.'
 return 'Could not send confirmation. Try again in a moment. Your guest workouts are still saved.'
}

// Display-only namespace, never an account lookup or claim credential.
export function guestDisplayLabel(id){return 'Guest-'+String(id||'').replaceAll('-','').slice(0,8).toUpperCase()}
export const adminGuestRow = row => row?.is_anonymous === true
export const visibleAdminUsers = (rows,showGuests) => rows.filter(row=>showGuests||!adminGuestRow(row)||Number(row.workout_count)!==0)
export const workoutCountLabel = count => {const n=Number(count||0);return n+' workout'+(n===1?'':'s')}
