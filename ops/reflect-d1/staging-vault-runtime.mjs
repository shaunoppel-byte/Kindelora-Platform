// Unmounted vault runtime; never receives source member DB, reference DB or auth pepper.
import {createStagingVaultGateway} from './staging-gateway.mjs';
import {createStagingJournalService} from './service.mjs';
import {requireStagingInventory} from './staging-runtime-inventory.mjs';
export function createStagingVaultRuntime({inventory,sourceOrigin,vaultOrigin,vaultDb,authorityBinding,now=Date.now,enabled=false}={}){
 const evidence=requireStagingInventory(inventory,enabled);
 const gateway=createStagingVaultGateway({sourceOrigin,vaultOrigin,vaultDb,authorityBinding,now,enabled:true});
 const journal=createStagingJournalService({vaultDb,origin:vaultOrigin,inventory:evidence,authenticate:gateway.authenticate,verifyEntitlement:gateway.verifyEntitlement,enabled:true});
 return Object.freeze({publicHandler:request=>new URL(request.url).pathname==='/api/journal'?journal(request):gateway.publicHandler(request),privateHandler:gateway.privateHandler});
}
