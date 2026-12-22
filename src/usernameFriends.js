// A username is a public friend handle, never a login or account claim credential.
export const normalizeFriendUsername=value=>String(value??'').trim().replace(/^@/,'').toLowerCase()
export function friendUsernameValidation(value){
 if(typeof value!=='string'||!/^[a-z][a-z0-9_-]{2,23}$/.test(value))return 'Use 3–24 characters, starting with a letter. Only letters, numbers, hyphens and underscores are allowed; no dots or spaces.'
 if(/^guest($|[-_])/.test(value)||['admin','support','workset'].includes(value))return 'This username is reserved. Choose a different username.'
 return ''
}
export const validFriendUsername=value=>!friendUsernameValidation(value)
export function usernameFriendMessage(status,action,name){
 switch(status){
  case 'found':return 'Member found. Send a request to connect.'
  case 'outgoing':return 'Friend request pending.'
  case 'incoming':return 'This member already sent you a request. Accept or decline it in Friend requests.'
  case 'accepted':return 'Already friends.'
  case 'declined':return 'A previous request was declined. Another username request is not available.'
  case 'self':return 'You cannot add yourself.'
  case 'choose_username':return 'Choose your username first.'
  case 'rate_limited':return 'Too many username lookups. Try again in a minute.'
  case 'conflict':return 'That username is taken or temporarily reserved. Your current username is unchanged.'
  case 'stale':return 'Your username changed in another session. Refresh and try again.'
  case 'already_claimed':return 'You already have a username. Refresh to view it.'
  case 'not_ready':return 'Your username is not ready. Refresh and try again.'
  case 'change_rate_limited':return 'Wait five minutes between username changes.'
  case 'invalid':return friendUsernameValidation(name)||'The server rejected this username. Choose another.'
  case 'unavailable':return ['claim','change'].includes(action)?'That username is unavailable. Choose another.':'No available member found for that exact username. Ask your friend for the handle shown under Your username, not their display name or email.'
  default:return 'Could not confirm the request.'
 }
}

// Never accept an apparently successful claim/rename with a different name.
export const confirmedUsernameChange=(data,requested)=>data?.status==='changed'&&validFriendUsername(requested)&&data.username===requested
