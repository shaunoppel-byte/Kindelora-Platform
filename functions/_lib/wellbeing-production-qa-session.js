// Reserved synthetic production identities only. No ordinary member can enter
// this path (ordinary IDs are UUIDs); no reusable credential or global QA bypass.
import {reply,hash,random,cookie,QA_SESSION_PREFIX,qaSessionHash} from '../api/member/_auth.js';
const PREFIX='wellbeing-prod-qa-';
export const isReservedQaId=id=>typeof id==='string'&&id.startsWith(PREFIX);
const ID=/^wellbeing-prod-qa-([0-9]{1,20})-([0-9]{1,6})-([0-9]{13})-([a-f0-9]{24})-(free|plus)$/;
export const qaDigestInput=(id,credential)=>'kin-wellbeing-qa-v1:'+id+':'+credential;
const reject=()=>reply({error:'Invalid credentials'},401);
function same(a,b){
 if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;
 let n=0;for(let i=0;i<a.length;i++)n|=a.charCodeAt(i)^b.charCodeAt(i);return n===0;
}
export function qaExpiry(user,now){
 const match=ID.exec(user?.id||'');
 if(!match||user.email_normalized!==user.id+'@example.invalid'||!user.email_verified_at||user.disabled_at||user.password_salt!=='qa-once-v1')return null;
 const expires=Number(match[3]);
 if(!Number.isSafeInteger(expires)||expires<=now||expires-now>30*60*1000)return null;
 return new Date(expires).toISOString();
}
export async function redeemQaSession({env,user,password,now=Date.now()}){
 const expires=qaExpiry(user,now);
 if(!expires||typeof password!=='string'||!/^[a-f0-9]{64}$/.test(password)||!/^[a-f0-9]{64}$/.test(user.password_hash||''))return reject();
 try{
  if(!same(await hash(qaDigestInput(user.id,password)),user.password_hash))return reject();
  const claim='qa-consumed:'+random(), unusable=random(), token=QA_SESSION_PREFIX+random().slice(QA_SESSION_PREFIX.length);
  const tokenHash=await qaSessionHash(token,env.MEMBER_AUTH_PEPPER);
  // One transaction; the unique claim prevents another concurrent redeemer from
  // inserting a session even if their conditional UPDATE loses the race.
  const results=await env.DB.batch([
   env.DB.prepare("UPDATE members SET password_salt=?,password_hash=? WHERE id=? AND email_normalized=? AND password_salt='qa-once-v1' AND password_hash=? AND disabled_at IS NULL AND email_verified_at IS NOT NULL").bind(claim,unusable,user.id,user.email_normalized,user.password_hash),
   env.DB.prepare("INSERT INTO member_sessions(token_hash,member_id,expires_at) SELECT ?,id,? FROM members WHERE id=? AND email_normalized=? AND password_salt=? AND password_hash=? AND disabled_at IS NULL AND email_verified_at IS NOT NULL").bind(tokenHash,expires,user.id,user.email_normalized,claim,unusable)
  ]);
  if(results?.[0]?.meta?.changes!==1||results?.[1]?.meta?.changes!==1)return reject();
  const seconds=Math.max(1,Math.floor((Date.parse(expires)-now)/1000));
  return reply({authenticated:true,member:{id:user.id,email:user.email_normalized}},200,{'set-cookie':cookie(token).replace('Max-Age=604800','Max-Age='+seconds)});
 }catch{return reply({error:'Member login temporarily unavailable'},503);}
}
