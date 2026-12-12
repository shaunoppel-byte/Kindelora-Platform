// Unmounted synthetic source runtime; no production DB, payment or trial configuration.
import {ready,member} from '../../functions/api/member/_auth.js';
import {verifyPlusEntitlement} from '../../functions/_lib/plus-entitlement.js';
import {createSourceAuthority} from './source-authority.mjs';
import {createStagingSourceGateway} from './staging-gateway.mjs';
import {requireStagingInventory} from './staging-runtime-inventory.mjs';
export function createStagingSourceRuntime({inventory,sourceOrigin,vaultOrigin,memberDb,referenceDb,memberAuthPepper,issuanceBinding,now=Date.now,enabled=false}={}){
 requireStagingInventory(inventory,enabled);
 if(typeof memberDb?.prepare!=='function'||typeof referenceDb?.prepare!=='function'||memberDb===referenceDb)throw Error('Staging source unavailable');
 const env=Object.freeze({DB:memberDb,MEMBER_AUTH_ENABLED:'true',MEMBER_AUTH_PEPPER:memberAuthPepper});
 const authority=createSourceAuthority({env,referenceDb,sourceOrigin,now,enabled:true});
 const syntheticMember=async request=>{const user=await member(request,env);return typeof user?.email_normalized==='string'&&user.email_normalized.endsWith('@example.invalid')&&!user.id.startsWith('trial-qa-')?user:null;};
 const access=subject=>verifyPlusEntitlement({db:memberDb,verifiedIdentitySubject:subject,now:new Date(now()).toISOString()});
 const gateway=createStagingSourceGateway({sourceOrigin,vaultOrigin,ready,member:syntheticMember,verifyMemberPlusAccess:({verifiedIdentitySubject})=>access(verifiedIdentitySubject),sourceReference:authority.sourceReference,verifySourceSession:authority.verifySourceSession,readEntitlement:access,issuanceBinding,enabled:true});
 return Object.freeze({publicHandler:request=>gateway.publicHandler(request,env),privateHandler:gateway.privateHandler});
}
