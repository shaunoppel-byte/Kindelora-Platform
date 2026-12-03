// Read-only wellbeing access gate. No premium payload is served here.
import {reply,ready,member} from '../member/_auth.js';
import {verifyPlusEntitlement} from '../../_lib/plus-entitlement.js';
export async function onRequestGet({request,env}={}){
 if(env?.KINDELORA_WELLBEING_RELEASE_APPROVED!=='true')return reply({available:false,entitled:false,reason:'wellbeing_not_released'},503);
 if(!env.WELLBEING_PRIVATE||typeof env.WELLBEING_PRIVATE.get!=='function'||typeof env.WELLBEING_PRIVATE.head!=='function')return reply({available:false,entitled:false,reason:'content_service_unavailable'},503);
 if(!ready(env))return reply({available:false,entitled:false,reason:'member_service_unavailable'},503);
 try{
  const user=await member(request,env);
  if(!user)return reply({available:false,entitled:false,reason:'authentication_required'},401);
  const result=await verifyPlusEntitlement({db:env.DB,verifiedIdentitySubject:user.id});
  if(result.reason==='unavailable')return reply({available:false,entitled:false,reason:'entitlement_unavailable'},503);
  return reply({available:result.entitled===true,entitled:result.entitled===true,reason:result.reason},result.entitled===true?200:403);
 }catch{return reply({available:false,entitled:false,reason:'entitlement_unavailable'},503)}
}
