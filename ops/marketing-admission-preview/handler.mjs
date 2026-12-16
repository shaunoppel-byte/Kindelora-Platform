import {policyFrom,SCOPE} from './budget.mjs';
const endpoint='https://kin-marketing-admission.internal/v1/reserve';
const respond=status=>new Response(null,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...(status===204?{'X-KIN-Admission':'reserved-v1'}:status===429?{'X-KIN-Admission':'limited-v1'}:{})}});
export async function admissionFetch(request,env){
 try{
  if(request.method!=='POST')return respond(405);
  if(request.url!==endpoint||request.body!==null||request.headers.get('X-KIN-Admission-Protocol')!=='reserve-v1'||['Cookie','Authorization','Referer','Origin'].some(name=>request.headers.has(name)))return respond(403);
  if(!policyFrom(env)||typeof env?.KIN_ADMISSION_BUDGET?.getByName!=='function')return respond(503);
  // Fixed brand/environment budget identity. Never forward the Request or any client input.
  const stub=env.KIN_ADMISSION_BUDGET.getByName(SCOPE);
  const verdict=await stub.reserve();
  return respond(verdict===204||verdict===429?verdict:503);
 }catch{return respond(503);}
}
