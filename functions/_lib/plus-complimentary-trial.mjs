// Complimentary access only. Never use this module to infer a paid subscriber,
// open a payment order, capture a card or create a recurring mandate.
export const TRIAL_MS=7*24*60*60*1000;
export const TERMS_VERSION='kin-card-free-trial-v1';
const DAY_MS=86400000;
// Conservative, bounded pilot. Expansion requires a separate capacity review.
export const TOTAL_LIMIT=25, DAILY_LIMIT=5;
const idOK=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{8,128}$/.test(id)&&!/^(trial-qa-|wellbeing-prod-qa-)/.test(id);
const clockOK=ms=>Number.isSafeInteger(ms)&&ms>=0&&ms<=8640000000000000-TRIAL_MS;
const enabled=env=>env?.KINDELORA_COMPLIMENTARY_TRIAL_ENABLED==='true'&&env?.KINDELORA_COMPLIMENTARY_TRIAL_DB_VERIFIED==='true'&&env?.MEMBER_AUTH_ENABLED==='true'&&!!env.DB&&env.DB!==env.PAYFAST_SANDBOX_DB&&typeof env.DB.prepare==='function';
const newClaimsEnabled=env=>enabled(env)&&env.KINDELORA_COMPLIMENTARY_TRIAL_CLAIMS_ENABLED==='true'&&env.KINDELORA_LIVE_TRIAL_CHECKOUT_RELEASE_APPROVED!=='true'&&env.KINDELORA_WELLBEING_RELEASE_APPROVED==='true';
// Read-only readiness: do not advertise a missing migration.
async function schemaReady(db){
 const r=await db.prepare("SELECT name FROM sqlite_schema WHERE name IN ('plus_complimentary_trials','plus_complimentary_trials_started','plus_complimentary_trials_insert_active','plus_complimentary_trials_end_only')").all();
 return r?.success===true&&new Set(r.results?.map(x=>x.name)).size===4;
}
const rowFor=(db,id)=>db.prepare('SELECT t.accepted_ms,t.expires_ms,t.ended_ms,t.terms_version FROM plus_complimentary_trials t JOIN members m ON m.id=t.member_id WHERE t.member_id=? AND m.disabled_at IS NULL AND m.email_verified_at IS NOT NULL').bind(id).first();
const validRow=(r,now)=>r&&clockOK(r.accepted_ms)&&r.accepted_ms<=now&&r.expires_ms===r.accepted_ms+TRIAL_MS&&r.terms_version===TERMS_VERSION&&(r.ended_ms===null||(Number.isSafeInteger(r.ended_ms)&&r.ended_ms>=r.accepted_ms&&r.ended_ms<r.expires_ms));
const resultFor=(r,now)=>validRow(r,now)?{state:r.ended_ms!==null?'ended':now>=r.expires_ms?'expired':'active',expiresAtMs:r.expires_ms}:null;
export async function readComplimentaryTrialAccess({env,verifiedMemberId,nowMs=Date.now()}={}){
 if(!enabled(env)||!idOK(verifiedMemberId)||!clockOK(nowMs))return {entitled:false};
 try{
  const r=resultFor(await rowFor(env.DB,verifiedMemberId),nowMs);
  return r?.state==='active'?{entitled:true,reason:'complimentary_trial',expiresAtMs:r.expiresAtMs}:{entitled:false};
 }catch{return {entitled:false};}
}
// All eligibility and capacity predicates are part of the INSERT below, so a
// concurrent claim cannot extend a pass or bypass the global/rolling-day caps.
// No paid checkout predicates are altered: a member may explicitly buy PLUS.
const eligibleSQL=`EXISTS (SELECT 1 FROM members m WHERE m.id=?1 AND m.disabled_at IS NULL AND m.email_verified_at IS NOT NULL)
 AND NOT EXISTS (SELECT 1 FROM plus_complimentary_trials WHERE member_id=?1)
 AND NOT EXISTS (SELECT 1 FROM plus_complimentary_grants WHERE member_id=?1 AND brand='KIN')
 AND NOT EXISTS (SELECT 1 FROM plus_trial_reservations WHERE member_id=?1 AND brand='KIN')
 AND NOT EXISTS (SELECT 1 FROM plus_customers c JOIN plus_subscriptions s ON s.customer_id=c.id WHERE c.identity_subject=?1 AND s.brand='KIN')
 AND NOT EXISTS (SELECT 1 FROM plus_customers c JOIN plus_orders o ON o.customer_id=c.id WHERE c.identity_subject=?1 AND o.brand='KIN' AND o.status IN ('pending','paid'))`;
const capacitySQL=`(SELECT COUNT(*) FROM plus_complimentary_trials)<?2 AND (SELECT COUNT(*) FROM plus_complimentary_trials WHERE accepted_ms>?3)<?4`;
async function room(db,now){
 const r=await db.prepare('SELECT (COUNT(*) < ? AND COALESCE(SUM(CASE WHEN accepted_ms>? THEN 1 ELSE 0 END),0) < ?) AS available FROM plus_complimentary_trials').bind(TOTAL_LIMIT,now-DAY_MS,DAILY_LIMIT).first();
 return r?.available===1;
}
export async function getComplimentaryTrial({env,user,nowMs=Date.now()}={}){
 if(!enabled(env)||!clockOK(nowMs))return {state:'unavailable'};
 try{
  if(!await schemaReady(env.DB))return {state:'unavailable'};
  if(user&&!idOK(user.id))return {state:'not_eligible'};
  if(user){
   const row=await rowFor(env.DB,user.id);
   if(row)return resultFor(row,nowMs)||{state:'unavailable'};
   // Eligibility includes current and prior paid subscriptions, grants, pending
   // orders and a prior PayFast trial; never query payment-provider/customer data.
   const e=await env.DB.prepare('SELECT ('+eligibleSQL+') AS eligible').bind(user.id).first();
   if(e?.eligible!==1)return {state:'not_eligible'};
  }
  if(!newClaimsEnabled(env)||!await room(env.DB,nowMs))return {state:'unavailable'};
  return {state:user?'eligible':'sign_in'};
 }catch{return {state:'unavailable'};}
}
export async function startComplimentaryTrial({env,user,nowMs=Date.now()}={}){
 if(!newClaimsEnabled(env)||!idOK(user?.id)||!clockOK(nowMs))return {state:'unavailable'};
 try{
  if(!await schemaReady(env.DB))return {state:'unavailable'};
  const existing=await rowFor(env.DB,user.id);
  if(existing)return resultFor(existing,nowMs)||{state:'unavailable'};
  const sql='INSERT INTO plus_complimentary_trials(member_id,accepted_ms,expires_ms,terms_version) SELECT ?1,?5,?6,?7 WHERE '+eligibleSQL+' AND '+capacitySQL+' ON CONFLICT(member_id) DO NOTHING';
  const write=await env.DB.prepare(sql).bind(user.id,TOTAL_LIMIT,nowMs-DAY_MS,DAILY_LIMIT,nowMs,nowMs+TRIAL_MS,TERMS_VERSION).run();
  if(write?.success!==true)return {state:'unavailable'};
  return await getComplimentaryTrial({env,user,nowMs});
 }catch{return {state:'unavailable'};}
}
export async function endComplimentaryTrial({env,user,nowMs=Date.now()}={}){
 if(!enabled(env)||!idOK(user?.id)||!clockOK(nowMs))return {state:'unavailable'};
 try{
  if(!await schemaReady(env.DB))return {state:'unavailable'};
  const r=await env.DB.prepare('UPDATE plus_complimentary_trials SET ended_ms=?1 WHERE member_id=?2 AND ended_ms IS NULL AND accepted_ms<=?1 AND expires_ms>?1 AND EXISTS (SELECT 1 FROM members m WHERE m.id=?2 AND m.disabled_at IS NULL AND m.email_verified_at IS NOT NULL)').bind(nowMs,user.id).run();
  if(r?.success!==true)return {state:'unavailable'};
  return await getComplimentaryTrial({env,user,nowMs});
 }catch{return {state:'unavailable'};}
}
