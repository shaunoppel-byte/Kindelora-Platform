// Synthetic client coordinator; account/session resolver is a test adapter, not production authentication.
import {provisionRecovery,recoverKey} from './reflect-recovery.mjs';
import {createPrivateSession} from './reflect-private-session.mjs';
export function createRecoverySession({store,recoveryStore,resolvePrincipal,session}){
  const journal=createPrivateSession({store,resolvePrincipal,session});
  // Expose only journal operations; raw key unlock remains private to this coordinator.
  const facade=Object.freeze(Object.fromEntries(['begin','edit','review','approve','discard','view','save','read','exportEncrypted','remove'].map(name=>[name,(...args)=>{if(busy||pending)throw Error('Recovery operation in progress');return journal[name](...args);}])));
  let pending=null,generation=0,busy=false;
  function principal(write=false){const p=resolvePrincipal(session);if(!p||p.authenticated!==true||(write&&p.canWrite!==true))throw Error('Access denied');return p.accountId;}
  function clear(){pending=null;}
  function lock(){generation++;clear();journal.lock();}
  function check(account,g,write=false){if(g!==generation||principal(write)!==account)throw Error('Session changed');}
  return Object.freeze({
    journal:facade,lock,
    async beginSetup(vault){if(busy||pending)throw Error('Setup unavailable');journal.lock();const account=principal(true);if(recoveryStore.read(session))throw Error('Vault already provisioned');const g=generation;busy=true;let prepared;try{prepared=await provisionRecovery(account,vault,1);check(account,g,true);pending={account,vault,record:prepared.record};return prepared.secret;}catch(e){prepared?.secret.fill(0);throw e;}finally{busy=false;}},
    async confirmSetup(secret){if(busy||!pending)throw Error('Setup unavailable');const p=pending,g=generation;check(p.account,g,true);busy=true;try{const key=await recoverKey(secret,p.account,p.vault,1,p.record);check(p.account,g,true);recoveryStore.create(session,p.vault,p.record);clear();journal.unlock(key);}finally{busy=false;}},
    async restore(secret){if(busy||pending)throw Error('Restore unavailable');journal.lock();const account=principal(),g=generation;const r=recoveryStore.read(session);if(!r)throw Error('Vault unavailable');busy=true;try{const key=await recoverKey(secret,account,r.vault,r.epoch,r.record);check(account,g);journal.unlock(key);}finally{busy=false;}}
  });
}
