// Synthetic integration; account adapter is a fixture, not production authentication.
export function createIntegratedVault({crypto,db,readAccount,makeStore,makeJournal,provision,recover,seal,open,journalDependencies}={}){
 const fail=()=>{throw Error("integrated vault unavailable")};
 const id=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
 if(!crypto||!db||![readAccount,makeStore,makeJournal,provision,recover,seal,open].every(f=>typeof f==="function"))fail();
 let binding=null,closed=false,key=null,pending=null,journal=null,busy=false,store=null;
 const drafts=new Set();
 const lock=()=>{closed=true;key=null;pending=null;const j=journal;journal=null;try{j?.lock()}catch{}for(const d of drafts){try{d.discard()}catch{}}drafts.clear();try{store?.lock()}catch{}};
 function account(){
  if(closed)fail();
  let a;try{a=readAccount()}catch{lock();fail()}
  if(!a||a.authenticated!==true||!id(a.vaultId)||!id(a.sessionId)){lock();fail()}
  const next=JSON.stringify([a.vaultId,a.sessionId]);
  if(binding===null)binding=next;else if(binding!==next){lock();fail()}
  if(a.entitled!==true)pending=null;
  return {authenticated:true,vaultId:a.vaultId,sessionId:a.sessionId,entitled:a.entitled===true,unlocked:key!==null};
 }
 account();store=makeStore({db,readAuthority:account});
 const exclusive=async fn=>{account();if(busy)fail();busy=true;try{return await fn()}finally{busy=false}};
 const scope=()=>({vaultId:account().vaultId,keyVersion:1});
 const requireKey=()=>{account();if(!key)fail();return key};
 function connect(){
  journal=makeJournal({...journalDependencies,readAuthority:account,store,keyVersion:1,
   sealPayload:async(s,p)=>seal(crypto,requireKey(),s,p),
   openPayload:async(s,e)=>open(crypto,requireKey(),s,e)});
 }
 const prepareEnrollment=()=>exclusive(async()=>{
  if(key||pending||!account().entitled)fail();
  const s=scope();const p=await provision(crypto,s);if(!account().entitled)fail();
  pending=p;return Object.freeze({recoveryCode:p.recoveryCode});
 });
 const cancelEnrollment=()=>{account();if(busy||key||!pending)fail();pending=null;return Object.freeze({cancelled:true})};
 const status=()=>{const a=account();return Object.freeze({unlocked:a.unlocked,entitled:a.entitled,enrollmentPending:pending!==null,busy})};
 const confirmEnrollment=({recoveryCode,confirmed}={})=>exclusive(async()=>{
  if(key||!pending||!account().entitled||confirmed!==true||recoveryCode!==pending.recoveryCode)fail();
  const p=pending;pending=null;
  try{key=p.vaultKey;store.saveRecovery(p.record);connect();return Object.freeze({unlocked:true})}catch{lock();fail()}
 });
 const unlock=({recoveryCode}={})=>exclusive(async()=>{
  if(key||pending)fail();
  const s=scope();const record=store.getRecovery(1);
  const k=await recover(crypto,s,record,recoveryCode);account();key=k;
  try{connect();return Object.freeze({unlocked:true})}catch{lock();fail()}
 });
 const begin=options=>{
  requireKey();if(drafts.size>=100)fail();const d=journal.begin(options);drafts.add(d);
  return Object.freeze({action:e=>{requireKey();return d.action(e)},save:async r=>{requireKey();const receipt=await d.save(r);drafts.delete(d);requireKey();return receipt},discard:()=>{d.discard();drafts.delete(d)}});
 };
 const read=async id=>{requireKey();const result=await journal.read(id);requireKey();return result};
 const list=options=>{requireKey();return store.list(options)};
 const remove=options=>{requireKey();return store.remove(options)};
 const project=async(method,options)=>{requireKey();const result=await journal[method](options);requireKey();return result};
 return Object.freeze({prepareEnrollment,cancelEnrollment,status,confirmEnrollment,unlock,lock,begin,read,list,remove,history:o=>project("history",o),weekly:o=>project("weekly",o),reportSource:o=>project("reportSource",o),memories:o=>project("memories",o),period:o=>project("period",o),signatures:o=>project("signatures",o),keepsakeSource:o=>project("keepsakeSource",o)});
}
