// Review candidate: no public API. Named entrypoint is for trusted service bindings only.
import {WorkerEntrypoint} from 'cloudflare:workers';
import {createStagingSourceRuntime} from '../staging-source-runtime.mjs';
const deny=()=>new Response('Unavailable',{status:503,headers:{'Cache-Control':'no-store'}});
export default {fetch:deny};
export class ReflectAuthority extends WorkerEntrypoint {
 async fetch(request){try{
  const e=this.env;if(e.REFLECT_STAGING_ENABLED!=='true')return deny();
  const runtime=createStagingSourceRuntime({inventory:JSON.parse(e.REFLECT_STAGING_INVENTORY),sourceOrigin:e.REFLECT_SOURCE_ORIGIN,vaultOrigin:e.REFLECT_VAULT_ORIGIN,memberDb:e.REFLECT_MEMBER_DB,referenceDb:e.REFLECT_REFERENCE_DB,memberAuthPepper:e.REFLECT_STAGING_MEMBER_PEPPER,issuanceBinding:e.REFLECT_ISSUANCE,enabled:true});
  return await runtime.privateHandler(request);
 }catch{return deny();}}
}
