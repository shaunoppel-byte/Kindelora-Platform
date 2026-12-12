// Synthetic integration harness only: injected principal and synchronous storage are test boundaries.
import {start,transition} from './reflect-review-prototype.mjs';
import {sealApprovedEntry,openEntry} from './reflect-vault-envelope.mjs';
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
export function createPrivateSession({store,resolvePrincipal,session}) {
  let key=null,account=null,draft=null,entry=null,base=0,pending=null,busy=false,epoch=0;
  const clear=()=>{draft=null;entry=null;base=0;pending=null;};
  const lock=()=>{epoch++;key=null;account=null;clear();};
  function requireAccess(write=false){
    const p=resolvePrincipal(session);
    if(!key||!p||p.authenticated!==true||p.accountId!==account){lock();throw Error('Vault locked');}
    if(write&&p.canWrite!==true)throw Error('Writing unavailable');
  }
  function editable(){requireAccess(true);if(busy||pending||!draft)throw Error('Draft unavailable');}
  function state(){return draft?{phase:draft.phase,revision:draft.revision,text:draft.text}:null;}
  return Object.freeze({
    unlock(k){if(busy)throw Error('Operation in progress');lock();const p=resolvePrincipal(session);if(!p||p.authenticated!==true||!id(p.accountId)||k?.type!=='secret'||k.extractable!==false||k.algorithm?.name!=='AES-GCM'||k.algorithm?.length!==256)throw Error('Unlock unavailable');key=k;account=p.accountId;},
    lock,
    begin(entryId){requireAccess(true);if(busy||draft||pending||!id(entryId))throw Error('Finish current draft');if(store.read(session,entryId)!==null)throw Error('Entry already exists');entry=entryId;base=0;draft=start();return state();},
    edit(text){editable();draft=transition(draft,{type:'edit',text});return state();},
    review(revision){editable();draft=transition(draft,{type:'review',revision,method:'read',completed:true});return state();},
    approve(revision,confirmed){editable();draft=transition(draft,{type:'approve',revision,confirmed});return state();},
    discard(){requireAccess();if(busy||pending)throw Error('Save unresolved');clear();},
    view(){requireAccess();return state();},
    async save(){requireAccess(true);if(busy||(!pending&&draft?.phase!=='approved'))throw Error('Approval required');busy=true;const observed=epoch;try{
      if(!pending){const snapshot=draft,entryId=entry,expected=base;const encrypted=await sealApprovedEntry(key,account,entryId,snapshot);if(observed!==epoch)throw Error('Vault locked');requireAccess(true);pending={entryId,expected,encrypted};draft=null;}
      if(observed!==epoch)throw Error('Vault locked');requireAccess(true);
      // Adapter must be synchronous and atomically compare the stored revision. Retain the same envelope on an ambiguous acknowledgement.
      const result=store.save(session,pending.entryId,pending.expected,pending.encrypted);
      if(result?.revision!==pending.encrypted.revision||typeof result.replayed!=='boolean')throw Error('Save acknowledgement unavailable');
      clear();return result;
    }finally{busy=false;}},
    async read(entryId){requireAccess();if(busy||!id(entryId))throw Error('Entry unavailable');busy=true;const observed=epoch;try{const e=store.read(session,entryId);if(!e)return null;const text=await openEntry(key,account,entryId,e.revision,e);if(observed!==epoch)throw Error('Vault locked');requireAccess();return {revision:e.revision,text};}finally{busy=false;}},
    exportEncrypted(){requireAccess();return store.exportEncrypted(session);},
    remove(entryId,revision){requireAccess();if(busy||pending||draft)throw Error('Finish current draft');return store.remove(session,entryId,revision);}
  });
}
