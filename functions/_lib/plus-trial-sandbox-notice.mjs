// Real owner-only transactional test mail, using the existing Resend account.
// Acceptance is never delivery. Owner-only, authenticated signed receipt
// confirmation is an independent fallback when provider lookup is unavailable.
// This is not a production customer notice implementation.
const DAY=86400000;
const id=s=>typeof s==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(s);
const int=n=>Number.isSafeInteger(n)&&n>=0;
const digest=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
const deny=reason=>({ok:false,reason});
const mail=s=>typeof s==='string'&&s.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
export const sandboxNoticeConfigured=env=>typeof env?.RESEND_API_KEY==='string'&&env.RESEND_API_KEY.startsWith('re_')&&typeof env.REGISTRATION_FROM_EMAIL==='string'&&!!env.REGISTRATION_FROM_EMAIL.trim();
const subject=o=>'KINDELORA trial QA — '+o.plan+' test agreement';
const text=(o,link)=>'SANDBOX TEST ONLY — no actual charge or membership.\nInitial fee: ZAR 0.00. Test recurring amount: ZAR '+(o.recurringMinor/100).toFixed(2)+' per '+(o.plan==='monthly'?'month':'year')+'. Seven full days from verified test setup; proposed billing date '+o.billingDate+' (South African time). Terms version: '+o.termsVersion+'.\nResume your test or check cancellation status: '+link+'\nDo not enter real card details. This is a test of the advance billing notice, not an actual subscription.';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const html=(o,link)=>{
 const amount=esc((o.recurringMinor/100).toFixed(2)),period=o.plan==='monthly'?'month':'year',date=esc(o.billingDate),terms=esc(o.termsVersion);
 return '<!doctype html><html lang="en"><body style="margin:0;background:#f4edf1;color:#281730;font-family:Arial,sans-serif"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f4edf1"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#fff9f5;border:1px solid #d5c1ce;border-radius:20px"><tr><td style="padding:28px 25px;background:#321a3c;color:#f9e4b7;border-radius:19px 19px 0 0"><div style="font-size:12px;letter-spacing:3px">✦ KINDELORA PLUS</div><h1 style="font-family:Georgia,serif;font-size:32px;font-weight:normal;line-height:1.16;margin:18px 0 9px">Seven days.<br><em>Just for you.</em></h1><p style="font-size:14px;line-height:1.6;margin:0;color:#eadce7">Your private sandbox test agreement</p></td></tr><tr><td style="padding:25px"><p style="font-size:13px;font-weight:bold;color:#633758;margin:0 0 18px">SANDBOX TEST ONLY · NO REAL CHARGE OR MEMBERSHIP</p><p style="font-size:16px;line-height:1.6">Here is your agreed test offer, ready for your secure PayFast sandbox authorisation.</p><table role="presentation" width="100%" cellspacing="0" cellpadding="10" style="background:#f2e7ee;border-radius:12px;color:#39223e"><tr><td>Initial fee</td><td align="right"><strong>ZAR 0.00</strong></td></tr><tr><td>Test recurring amount</td><td align="right"><strong>ZAR '+amount+' / '+period+'</strong></td></tr><tr><td>Proposed billing date</td><td align="right"><strong>'+date+'</strong></td></tr></table><p style="font-size:14px;line-height:1.6">Seven full days from verified test setup. Proposed date is South African time. Terms version: '+terms+'.</p><p style="margin:24px 0"><a href="'+esc(link)+'" style="display:inline-block;background:#e8c995;color:#281730;border-radius:9px;padding:14px 20px;font-weight:bold;text-decoration:none">Resume or manage your test →</a></p><p style="font-size:13px;line-height:1.6">Do not enter real card details. This is a test of the advance billing notice, not an actual subscription. If setup has already occurred, the link opens provider status and cancellation.</p></td></tr><tr><td align="center" style="padding:18px;border-top:1px solid #e8dbe5;font-size:12px;color:#735d70">KINDELORA · Kindness at heart · Private owner QA</td></tr></table></td></tr></table></body></html>';
};
const proofPayload=(o,owner,recipient)=>new TextEncoder().encode(JSON.stringify(['KIN-sandbox-receipt-v1',owner,recipient,o.quoteRef,o.reference,o.plan,o.recurringMinor,o.billingDate,o.latestActivationMs,o.termsVersion]));
const proofKey=env=>crypto.subtle.importKey('raw',new TextEncoder().encode(env.MEMBER_AUTH_PEPPER),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
const signReceipt=async(o,owner,recipient,env)=>Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',await proofKey(env),proofPayload(o,owner,recipient))),b=>b.toString(16).padStart(2,'0')).join('');
const verifyReceipt=async(proof,o,owner,recipient,env)=>typeof proof==='string'&&/^[a-f0-9]{64}$/.test(proof)&&crypto.subtle.verify('HMAC',await proofKey(env),Uint8Array.from(proof.match(/../g),v=>parseInt(v,16)),proofPayload(o,owner,recipient));
export async function sandboxTrialNotice({db,env,owner,ownerEmail,offer,action,explicit,proof,nowMs,clock=()=>Date.now(),fetchImpl=fetch}={}){
 if(!sandboxNoticeConfigured(env)||!mail(ownerEmail)||!offer?.ok||offer.environment!=='sandbox'||!int(nowMs)||nowMs>=offer.latestActivationMs||!['send','verify','read','confirm-receipt'].includes(action))return deny('notice_unavailable');
 const email=ownerEmail.trim().toLowerCase(),recipient=await digest('KIN-sandbox-notice-v1:'+email+':'+env.MEMBER_AUTH_PEPPER);
 const read=()=>db.prepare("SELECT owner_subject,recipient_digest,accepted_ms,provider_id,delivered_ms FROM kin_sandbox_trial_notices WHERE quote_ref=?").bind(offer.quoteRef).first();
 const matches=r=>r&&r.owner_subject===owner&&r.recipient_digest===recipient&&int(r.accepted_ms)&&r.accepted_ms>=offer.quotedAtMs&&r.accepted_ms<=nowMs;
 const response=r=>({ok:true,noticeAccepted:id(r.provider_id),noticeDelivered:int(r.delivered_ms),acceptedAtMs:r.accepted_ms,deliveredAtMs:r.delivered_ms,evidenceRef:r.provider_id?'mail_'+r.provider_id:null});
 try{
  let r=await read();
  if(action==='send'){
   if(explicit!==true)return deny('explicit_consent_required');
   if(r)return matches(r)?response(r):deny('notice_identity_mismatch');
   // Atomic per-quote reservation and four actual attempts per owner per 24h.
   // Owner QA only: allows monthly and annual retesting after two initial attempts.
   const inserted=await db.prepare("INSERT INTO kin_sandbox_trial_notices (quote_ref,owner_subject,recipient_digest,accepted_ms) SELECT ?,?,?,? WHERE (SELECT COUNT(*) FROM kin_sandbox_trial_notices WHERE owner_subject=? AND accepted_ms>?)<4 ON CONFLICT DO NOTHING").bind(offer.quoteRef,owner,recipient,nowMs,owner,nowMs-DAY).run();
   if(inserted?.success!==true||inserted.meta?.changes!==1)return deny('notice_limit_or_already_reserved');
   const link='https://kindelora.pages.dev/trial-sandbox-qa.html?reference='+encodeURIComponent(offer.reference)+'#receipt='+await signReceipt(offer,owner,recipient,env);
   const sent=await fetchImpl('https://api.resend.com/emails',{method:'POST',redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(8000),headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'kin-trial-qa/'+offer.quoteRef},body:JSON.stringify({from:env.REGISTRATION_FROM_EMAIL,to:[email],subject:subject(offer),text:text(offer,link),html:html(offer,link)})});
   if(!sent.ok||sent.status!==200)return deny('notice_send_unconfirmed');
   const d=await sent.json();if(!id(d.id))return deny('notice_send_unconfirmed');
   await db.prepare("UPDATE kin_sandbox_trial_notices SET provider_id=? WHERE quote_ref=? AND provider_id IS NULL").bind(d.id,offer.quoteRef).run();
   r=await read();
   if(!matches(r)||r.provider_id!==d.id)return deny('notice_persistence_failed');
   return response(r);
  }
  if(!matches(r)||!id(r.provider_id))return deny('notice_not_confirmed');
  if(int(r.delivered_ms))return r.delivered_ms<=nowMs&&offer.earliestChargeMs-r.delivered_ms>=7*DAY?response(r):deny('notice_timing_invalid');
  if(action==='read')return response(r);
  if(action==='confirm-receipt'){
   if(explicit!==true||!await verifyReceipt(proof,offer,owner,recipient,env))return deny('receipt_confirmation_invalid');
  }else{
  const check=await fetchImpl('https://api.resend.com/emails/'+r.provider_id,{method:'GET',redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(8000),headers:{Authorization:'Bearer '+env.RESEND_API_KEY,Accept:'application/json'}});
  if(!check.ok||check.status!==200)return deny([401,403].includes(check.status)?'notice_lookup_permission_denied':check.status===429?'notice_lookup_rate_limited':'notice_lookup_unavailable');
  const d=await check.json();
  if(d.id!==r.provider_id||d.subject!==subject(offer)||!Array.isArray(d.to)||d.to.length!==1||typeof d.to[0]!=='string'||d.to[0].toLowerCase()!==email)return deny('notice_receipt_mismatch');
  // Do not infer delivered from queued/sent/opened/unknown provider status.
  if(d.last_event!=='delivered')return response(r);
  }
  const observed=Math.max(nowMs,clock());
  if(!int(observed)||observed>=offer.latestActivationMs||offer.earliestChargeMs-observed<7*DAY)return deny('notice_timing_invalid');
  await db.prepare("UPDATE kin_sandbox_trial_notices SET delivered_ms=? WHERE quote_ref=? AND provider_id=? AND delivered_ms IS NULL").bind(observed,offer.quoteRef,r.provider_id).run();
  r=await read();
  if(!matches(r)||!int(r.delivered_ms)||r.delivered_ms>observed)return deny('notice_persistence_failed');
  return response(r);
 }catch{return deny('notice_unavailable');}
}
