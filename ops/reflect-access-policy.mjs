// Candidate server-side authorization contract. Inputs MUST come from trusted server authorities, never request JSON.
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const existing=new Set(['read','export','delete','restore']);
const writing=new Set(['setup','create','update']);
export function authorizeReflect({principal,operation,owner,entitlement,releaseApproved=false}={}){
  const deny=reason=>Object.freeze({allowed:false,reason});
  if(releaseApproved!==true)return deny('not_released');
  if(principal?.authenticated!==true||principal?.verified!==true||principal?.active!==true||principal?.kind!=='member'||!id(principal.id)||principal.id.startsWith('wellbeing-prod-qa-'))return deny('authentication_required');
  if(!existing.has(operation)&&!writing.has(operation))return deny('unsupported_operation');
  if(operation==='setup'){if(owner!==null)return deny('vault_exists_or_unknown');}
  else if(owner!==principal.id)return deny('not_owner');
  // Existing owners retain access to their own history even if entitlement is unavailable.
  // A verified, active session is still mandatory; this cannot grant write access.
  if(writing.has(operation)&&!(entitlement?.verified===true&&entitlement?.entitled===true&&entitlement?.subject===principal.id))return deny('write_entitlement_required');
  return Object.freeze({allowed:true,subject:principal.id});
}
