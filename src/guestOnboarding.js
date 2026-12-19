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
