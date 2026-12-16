// Private binding contract only. No public URL fallback, original request,
// identifiers or request-derived headers are forwarded to the admission service.
const serviceURL='https://kin-marketing-admission.internal/v1/reserve';
const marker='X-KIN-Admission';
const unavailable=503;
export function marketingAdmissionReady(env){
 return env?.KIN_MARKETING_ADMISSION_VERIFIED==='true'&&typeof env?.KIN_MARKETING_ADMISSION?.fetch==='function';
}
export async function reserveMarketingPoint(env,timeoutMs=750){
 if(!marketingAdmissionReady(env)||!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>750)return unavailable;
 const controller=new AbortController();let timer;
 try{
  const request=new Request(serviceURL,{method:'POST',headers:{'X-KIN-Admission-Protocol':'reserve-v1'},cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:controller.signal});
  const timeout=new Promise(resolve=>{timer=setTimeout(()=>{controller.abort();resolve(null);},timeoutMs);});
  const r=await Promise.race([env.KIN_MARKETING_ADMISSION.fetch(request),timeout]);
  if(controller.signal.aborted||!(r instanceof Response)||r.redirected||r.body!==null||r.headers.get('Cache-Control')!=='no-store')return unavailable;
  if(r.status===204&&r.headers.get(marker)==='reserved-v1')return 204;
  if(r.status===429&&r.headers.get(marker)==='limited-v1')return 429;
  return unavailable;
 }catch{return unavailable;}
 finally{clearTimeout(timer);}
}
