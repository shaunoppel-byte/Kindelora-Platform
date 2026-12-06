// PayFast subscription API, sandbox exclusively. No charge/adhoc/update paths.
import {md5} from './payfast-md5.js';
const encode=s=>encodeURIComponent(s).replace(/%20/g,'+').replace(/[!'()*~]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
const deny=reason=>({ok:false,reason,grantEntitlement:false});
export async function sandboxSubscriptionRequest({action,token,merchantId,passphrase,nowMs=Date.now(),fetchImpl=fetch}={}){
 if(!['fetch','cancel'].includes(action)||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(token||'')||!/^\d{8}$/.test(merchantId||'')||typeof passphrase!=='string'||!passphrase.trim()||passphrase.length>256||!Number.isSafeInteger(nowMs)||nowMs<0)return deny('invalid_request');
 const timestamp=new Date(nowMs).toISOString().slice(0,19)+'+00:00';
 const h={'merchant-id':merchantId,version:'v1',timestamp};
 const values={...h,passphrase:passphrase.trim()};
 h.signature=md5(Object.keys(values).sort().map(k=>k+'='+encode(values[k])).join('&'));
 try{
  const r=await fetchImpl('https://api.payfast.co.za/subscriptions/'+token+'/'+action+'?testing=true',{method:action==='fetch'?'GET':'PUT',headers:{...h,accept:'application/json'},redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(8000)});
  if(r.status!==200||!r.ok)return deny('provider_unavailable');
  const text=await r.text();if(text.length>16384)return deny('invalid_response');
  const d=JSON.parse(text);if(d.code!==200||d.status!=='success')return deny('provider_rejected');
  if(action==='cancel')return d.data?.response===true?{ok:true,cancellationAcknowledged:true,grantEntitlement:false}:deny('cancellation_unconfirmed');
  const v=d.data?.response;
  if(!v||typeof v!=='object'||Array.isArray(v)||v.token!==token||typeof v.status_text!=='string')return deny('subscription_unverified');
  if(v.status_text==='CANCELLED'||v.status_text==='CANCELED')return {ok:true,cancelled:true,grantEntitlement:false};
  if(v.status!==1||v.status_text!=='ACTIVE'||!Number.isSafeInteger(v.amount)||!Number.isSafeInteger(v.frequency)||!Number.isSafeInteger(v.cycles)||!Number.isSafeInteger(v.cycles_complete)||typeof v.run_date!=='string'||!Number.isFinite(Date.parse(v.run_date)))return deny('subscription_unverified');
  return {ok:true,cancelled:false,amountMinor:v.amount,frequency:v.frequency,cycles:v.cycles,cyclesComplete:v.cycles_complete,nextRunMs:Date.parse(v.run_date),grantEntitlement:false};
 }catch{return deny('provider_unavailable');}
}
export function matchSandboxSchedule({provider,reservation}={}){
 return provider?.ok===true&&provider.cancelled===false&&provider.amountMinor===reservation?.recurring_minor&&provider.frequency===(reservation?.plan==='monthly'?3:reservation?.plan==='annual'?6:-1)&&provider.cycles===0&&provider.cyclesComplete===0&&provider.nextRunMs>=reservation.earliest_charge_ms&&new Date(provider.nextRunMs+7200000).toISOString().slice(0,10)===reservation.billing_date;
}
