// Synthetic approval-to-encryption bridge. All callers and identities are fixtures.
import {start,transition} from "./reflect-review-prototype.mjs";
import {seal} from "./reflect-vault-envelope.mjs";
export function createSyntheticVaultSession({crypto,key,vaultId,entryId,keyVersion}){
 let state=start(),closed=false,busy=false;
 const reject=()=>{throw new Error("vault session unavailable")};
 const lock=()=>{closed=true;state=null;key=null;};
 const act=event=>{
  if(closed||busy||event?.type==="handoff")reject();
  if(event?.type==="discard"){lock();return Object.freeze({phase:"closed"});}
  state=transition(state,event);
  return Object.freeze({phase:state.phase,revision:state.revision,text:state.text});
 };
 const save=async revision=>{
  if(closed||busy)reject();
  const approved=transition(state,{type:"handoff",revision});
  busy=true;
  try{
   const envelope=await seal(crypto,key,{vaultId,entryId,keyVersion,revision:approved.revision},approved.text);
   if(closed)reject();
   lock();return envelope;
  }catch{lock();reject();}
 };
 return Object.freeze({act,save,lock});
}
