// Review candidate: no public API. Named entrypoint is for trusted service bindings only.
import {WorkerEntrypoint} from 'cloudflare:workers';
import {createStagingVaultRuntime} from '../staging-vault-runtime.mjs';
const deny=()=>new Response('Unavailable',{status:503,headers:{'Cache-Control':'no-store'}});
export default {fetch:deny};
export class ReflectIssuance extends WorkerEntrypoint {
 async fetch(request){try{
  const e=this.env;if(e.REFLECT_STAGING_ENABLED!=='true')return deny();
  const runtime=createStagingVaultRuntime({inventory:JSON.parse(e.REFLECT_STAGING_INVENTORY),sourceOrigin:e.REFLECT_SOURCE_ORIGIN,vaultOrigin:e.REFLECT_VAULT_ORIGIN,vaultDb:e.REFLECT_VAULT_DB,authorityBinding:e.REFLECT_AUTHORITY,enabled:true});
  return await runtime.privateHandler(request);
 }catch{return deny();}}
}
