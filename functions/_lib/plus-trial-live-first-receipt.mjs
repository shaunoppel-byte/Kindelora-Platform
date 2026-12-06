// Read-only independent PayFast payment lookup and transaction-history proof.
// No charge, refund or subscription mutation API is reachable here.
import {md5} from './payfast-md5.js';
import {liveTrialEvidenceReady} from './plus-trial-live-evidence.mjs';
const DAY=86400000,offset=7200000;
const int=n=>Number.isSafeInteger(n)&&n>=0;
const date=s=>new Date(s+offset).toISOString().slice(0,10);
const encode=s=>encodeURIComponent(s).replace(/%20/g,'+').replace(/[!'()*~]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
const deny=reason=>({verified:false,reason});
const minor=s=>typeof s==='string'&&/^[0-9]{1,9}\.[0-9]{2}$/.test(s)?Number(s.replace('.','')):null;
// Strict RFC4180 subset, including quoted commas, escaped quotes and CRLF.
// No returned personal details are persisted or logged.
export function parsePayfastHistory(csv){
 if(typeof csv!=='string'||csv.length>1024*1024)return null;
 const rows=[];let row=[],cell='',quoted=false,closed=false;
 for(let i=0;i<csv.length;i++){
  const c=csv[i];
  if(quoted){if(c==='"'){if(csv[i+1]==='"'){cell+='"';i++;}else{quoted=false;closed=true;}}else cell+=c;continue;}
  if(c==='"'){if(cell||closed)return null;quoted=true;continue;}
  if(c===','||c==='\n'||c==='\r'){
   row.push(cell);cell='';closed=false;
   if(c!==','){if(c==='\r'&&csv[i+1]==='\n')i++;rows.push(row);row=[];if(rows.length>1001)return null;}
   continue;
  }
  if(closed)return null;cell+=c;
 }
 if(quoted)return null;
 if(cell||row.length||closed){row.push(cell);rows.push(row);}
 if(!rows.length||rows.length>1001)return null;
 const header=rows.shift();if(new Set(header).size!==header.length)return null;
 const keys=['Date','Type','Sign','Currency','Gross','M Payment ID','PF Payment ID'];
 if(keys.some(k=>!header.includes(k)))return null;
 const cols=keys.map(k=>header.indexOf(k)),out=[];
 for(const r of rows){if(r.length!==header.length)return null;out.push(Object.fromEntries(keys.map((k,i)=>[k,r[cols[i]]])));}
 return out;
}
function timestampSast(s){
 if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(s))return null;
 const n=Date.parse(s.replace(' ','T')+'+02:00');
 return int(n)&&new Date(n+offset).toISOString().slice(0,19)===s.replace(' ','T')?n:null;
}
export async function verifyFirstTrialPayment({env,reference,clock=()=>Date.now(),fetchImpl=fetch}={}){
 if(!liveTrialEvidenceReady(env)||env.PAYFAST_TRIAL_LIVE_PAYMENT_HISTORY_ENABLED!=='true'||env.PAYFAST_TRIAL_LIVE_HISTORY_TIMEZONE_VERIFIED!=='Africa/Johannesburg'||!/^\d{8}$/.test(env.PAYFAST_LIVE_MERCHANT_ID)||!/^kin_live_trial_[A-Za-z0-9_-]{1,112}$/.test(reference||''))return deny('payment_verification_disabled');
 try{
  const db=env.DB;
  const r=await db.prepare("SELECT t.reference,t.plan,t.recurring_minor,t.earliest_charge_ms,a.next_charge_ms,e.provider_payment_ref,e.merchant_id,e.observed_ms,e.mandate_digest FROM plus_trial_reservations t JOIN plus_trial_live_verified_activation a ON a.trial_reference=t.reference JOIN plus_trial_live_provider_evidence e ON e.trial_reference=t.reference AND e.mandate_digest=a.mandate_digest WHERE t.reference=? AND t.brand='KIN' AND t.status='trialing' AND t.cancel_requested_ms IS NULL AND e.classification='positive_receipt_observed' AND e.amount_minor=t.recurring_minor AND NOT EXISTS (SELECT 1 FROM plus_trial_verified_conversions c WHERE c.trial_reference=t.reference) AND NOT EXISTS (SELECT 1 FROM plus_trial_live_provider_evidence other WHERE other.trial_reference=t.reference AND (other.mandate_digest<>a.mandate_digest OR other.classification NOT IN ('zero_setup_observed','positive_receipt_observed') OR (other.amount_minor>0 AND other.provider_payment_ref<>e.provider_payment_ref))) ORDER BY e.observed_ms,e.provider_payment_ref LIMIT 1").bind(reference).first();
  const now=clock();
  if(!r||r.merchant_id!==env.PAYFAST_LIVE_MERCHANT_ID||!/^[0-9]{1,18}$/.test(r.provider_payment_ref)||!int(now)||!int(r.observed_ms)||r.observed_ms>now||!int(r.next_charge_ms)||r.next_charge_ms<r.earliest_charge_ms||r.observed_ms<r.next_charge_ms||r.observed_ms-r.next_charge_ms>3*DAY)return deny('eligible_payment_unavailable');
  const get=async(path,max)=>{
   const at=clock();if(!int(at))throw Error('clock');
   const h={'merchant-id':env.PAYFAST_LIVE_MERCHANT_ID,version:'v1',timestamp:new Date(at).toISOString().slice(0,19)+'+00:00'};
   const url=new URL('https://api.payfast.co.za'+path);
   const v={...h,...Object.fromEntries(url.searchParams),passphrase:env.PAYFAST_LIVE_PASSPHRASE.trim()};
   h.signature=md5(Object.keys(v).sort().map(k=>k+'='+encode(v[k])).join('&'));
   const res=await fetchImpl(url.href,{method:'GET',headers:{...h,accept:'application/json','Cache-Control':'no-cache'},redirect:'manual',signal:AbortSignal.timeout(8000)});
   if(!res.ok||res.status!==200)throw Error('provider');
   const reader=res.body?.getReader();if(!reader)throw Error('body');
   let size=0;const chunks=[];while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel();throw Error('size');}chunks.push(value);}
   const all=new Uint8Array(size);let pos=0;for(const c of chunks){all.set(c,pos);pos+=c.byteLength;}return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(all));
  };
  const q=await get('/process/query/'+r.provider_payment_ref,16384),v=q.data?.response;
  if(q.code!==200||q.status!=='success'||String(v?.pf_payment_id)!==r.provider_payment_ref||v?.m_payment_id!==reference||v?.status!=='COMPLETE'||v?.amount!==r.recurring_minor||v?.cc_status!=='00')return deny('transaction_mismatch');
  // Use only the bounded initial billing window; full history/PII is never saved.
  const h=await get('/transactions/history?from='+date(r.next_charge_ms)+'&to='+date(r.observed_ms)+'&limit=1000&offset=0',2*1024*1024);
  const rows=parsePayfastHistory(h.response);
  if(!rows||rows.length>=1000)return deny('history_unavailable_or_incomplete');
  const matches=rows.filter(x=>x['PF Payment ID']===r.provider_payment_ref);
  if(matches.length!==1||rows.some(x=>x['M Payment ID']===reference&&x['PF Payment ID']!==r.provider_payment_ref&&x.Type==='FUNDS_RECEIVED'&&x.Sign==='CREDIT'&&minor(x.Gross)>0))return deny('history_payment_ambiguous');
  const x=matches[0],paidMs=timestampSast(x.Date);
  if(x['M Payment ID']!==reference||x.Type!=='FUNDS_RECEIVED'||x.Sign!=='CREDIT'||x.Currency!=='ZAR'||minor(x.Gross)!==r.recurring_minor||!int(paidMs)||paidMs<r.next_charge_ms||paidMs>r.observed_ms)return deny('history_payment_mismatch');
  const verified=clock();if(!int(verified)||verified<now)return deny('clock_unavailable');
  // No caller-supplied timestamp or receipt fields may reach this write.
  try{await db.prepare("INSERT INTO plus_trial_live_verified_first_receipts (trial_reference,provider_payment_ref,mandate_digest,amount_minor,paid_ms,verified_ms,verification_method) VALUES (?,?,?,?,?,?,'payfast_live_itn_query_and_history') ON CONFLICT DO NOTHING").bind(reference,r.provider_payment_ref,r.mandate_digest,r.recurring_minor,paidMs,verified).run();}catch{}
  const saved=await db.prepare("SELECT provider_payment_ref,mandate_digest,amount_minor,paid_ms FROM plus_trial_live_verified_first_receipts WHERE trial_reference=?").bind(reference).first();
  if(saved?.provider_payment_ref!==r.provider_payment_ref||saved.mandate_digest!==r.mandate_digest||saved.amount_minor!==r.recurring_minor||saved.paid_ms!==paidMs)return deny('receipt_not_committed');
  return {verified:true,reason:'first_receipt_verified',grantEntitlement:false};
 }catch{return deny('payment_verification_unavailable');}
}
