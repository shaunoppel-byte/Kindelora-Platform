// Member-facing access composition. Never use for revenue or paid-only checks.
// Preserve the original paid and complimentary path even if trial tables are
// absent or the separate trial feature is disabled.
import {verifyPlusEntitlement} from './plus-entitlement.js';
import {readComplimentaryTrialAccess} from './plus-complimentary-trial.mjs';
import {readVerifiedLiveTrialAccess} from './plus-trial-live-access.mjs';
export async function verifyMemberPlusAccess({env,verifiedIdentitySubject,now=new Date().toISOString()}={}){
 const paid=await verifyPlusEntitlement({db:env?.DB,verifiedIdentitySubject,now});
 if(paid.entitled||paid.reason!=='not_entitled')return paid;
 const trial=await readVerifiedLiveTrialAccess({db:env?.DB,env,verifiedMemberId:verifiedIdentitySubject,nowMs:Date.parse(now)});
 if(trial.entitled)return {entitled:true,reason:'verified_live_trial',expiresAtMs:trial.expiresAtMs};
 const pass=await readComplimentaryTrialAccess({env,verifiedMemberId:verifiedIdentitySubject,nowMs:Date.parse(now)});
 return pass.entitled?pass:paid;
}
