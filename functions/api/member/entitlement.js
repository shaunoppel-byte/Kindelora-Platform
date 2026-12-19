import {reply,ready,member} from "./_auth.js";
import {verifyMemberPlusAccess} from "../../_lib/plus-trial-member-access.mjs";

// A login proves identity, not payment. Bind PLUS to the authenticated member ID,
// never an email string supplied by the browser or an unrelated finance table.
export async function onRequestGet({request,env}){
 if(!ready(env))return reply({error:"Member access unavailable"},503);
 try{
  const user=await member(request,env);
  if(!user)return reply({authenticated:false,plus:false},401);
  const verified=await verifyMemberPlusAccess({
   env,
   verifiedIdentitySubject:user.id
  });
  if(verified.reason==="unavailable")return reply({error:"Membership verification unavailable"},503);
  return reply({authenticated:true,plus:verified.entitled,memberId:user.id,...(verified.reason==="active"?{reason:"active"}:verified.reason==="complimentary_trial"?{reason:verified.reason,expiresAtMs:verified.expiresAtMs}:{})});
 }catch{
  return reply({error:"Member access unavailable"},503);
 }
}
