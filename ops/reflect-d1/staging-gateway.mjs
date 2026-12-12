// Unmounted staging authentication composition. Not a Worker entrypoint or deployment approval.
// Public and private handlers MUST be attached to separately reviewed provider entrypoints.
import {createPrivateAuthorityClient,createPrivateAuthorityHandler} from './private-authority.mjs';
import {createPrivateIssuanceClient,createPrivateIssuanceHandler} from './private-issuance.mjs';
import {createBoundSourceHandoff,createVaultHttp} from './vault-http.mjs';
import {createVaultSessions} from './vault-session.mjs';
const originOK=x=>{try{return typeof x==='string'&&x.startsWith('https://')&&new URL(x).origin===x;}catch{return false;}};
function preflight({sourceOrigin,vaultOrigin,enabled}){
 if(enabled!==true||!originOK(sourceOrigin)||!originOK(vaultOrigin)||sourceOrigin===vaultOrigin)throw Error('Staging gateway unavailable');
}
export function createStagingSourceGateway({sourceOrigin,vaultOrigin,ready,member,verifyMemberPlusAccess,sourceReference,verifySourceSession,readEntitlement,issuanceBinding,enabled=false}={}){
 preflight({sourceOrigin,vaultOrigin,enabled});
 if(![ready,member,verifyMemberPlusAccess,sourceReference,verifySourceSession,readEntitlement].every(f=>typeof f==='function')||typeof issuanceBinding?.fetch!=='function')throw Error('Staging source unavailable');
 const issuance=createPrivateIssuanceClient({binding:issuanceBinding,audience:vaultOrigin,enabled:true});
 const publicHandler=createBoundSourceHandoff({sourceOrigin,vaultOrigin,ready,member,verifyMemberPlusAccess,sourceReference,hasVault:issuance.hasVault,sessions:issuance,enabled:true});
 const privateHandler=createPrivateAuthorityHandler({verifySourceSession,readEntitlement,enabled:true});
 return Object.freeze({publicHandler,privateHandler});
}
export function createStagingVaultGateway({sourceOrigin,vaultOrigin,vaultDb,authorityBinding,now=Date.now,enabled=false}={}){
 preflight({sourceOrigin,vaultOrigin,enabled});
 if(typeof vaultDb?.prepare!=='function'||typeof authorityBinding?.fetch!=='function')throw Error('Staging vault unavailable');
 const authority=createPrivateAuthorityClient({binding:authorityBinding,enabled:true});
 const sessions=createVaultSessions({db:vaultDb,audience:vaultOrigin,verifySourceSession:authority.verifySourceSession,now,enabled:true});
 const http=createVaultHttp({origin:vaultOrigin,sessions,now,enabled:true});
 const hasVault=async subject=>Boolean(await vaultDb.prepare('SELECT owner FROM reflect_vault WHERE owner=?').bind(subject).first());
 const privateHandler=createPrivateIssuanceHandler({audience:vaultOrigin,sessions,hasVault,enabled:true});
 return Object.freeze({publicHandler:http.handle,privateHandler,authenticate:http.authenticate,verifyEntitlement:authority.verifyEntitlement});
}
