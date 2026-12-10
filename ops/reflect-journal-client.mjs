// Synthetic integration only; not a deployed vault or trusted authorization boundary.
export function createSyntheticJournalClient({readAuthority,store,sealPayload,openPayload,start,transition,buildHistory,buildWeeklyPreview,discoverMemories,buildPeriod,signatureExperiences,keyVersion=1}={}){
 const fail=()=>{throw Error("journal operation rejected")};
 const id=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
 const version=x=>Number.isSafeInteger(x)&&x>=0;
 const validDate=x=>typeof x==="string"&&/^[1-9]\d{3}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+"T00:00:00Z"))&&new Date(Date.parse(x+"T00:00:00Z")).toISOString().slice(0,10)===x;
 if(![readAuthority,sealPayload,openPayload,start,transition,buildHistory,buildWeeklyPreview].every(x=>typeof x==="function")||!store||!version(keyVersion)||keyVersion===0)fail();
 let binding=null,closed=false;
 function authority(write=false){
  if(closed)fail();
  let a;try{a=readAuthority()}catch{closed=true;binding=null;fail()}
  if(!a||a.authenticated!==true||a.unlocked!==true||!id(a.sessionId)||!id(a.vaultId)){closed=true;binding=null;fail()}
  if(write&&a.entitled!==true)fail();
  const next=JSON.stringify([a.vaultId,a.sessionId]);
  if(binding===null)binding=next;else if(binding!==next){closed=true;fail()}
  return {vaultId:a.vaultId,sessionId:a.sessionId};
 }
 authority();
 const lock=()=>{closed=true;binding=null;};
 const scope=(a,entryId,revision,k=keyVersion)=>({vaultId:a.vaultId,entryId,revision,keyVersion:k});
 const defaults=()=>Object.freeze({collection:"Uncategorised",favorite:false,tags:Object.freeze([])});
 function organise(value){
  const validLabel=x=>typeof x==="string"&&x.length>0&&x.length<=100&&x===x.trim()&&!/[\u0000-\u001f\u007f]/.test(x);
  if(!value||Object.keys(value).length!==3||!["collection","favorite","tags"].every(k=>Object.hasOwn(value,k))||!validLabel(value.collection)||typeof value.favorite!=="boolean"||!Array.isArray(value.tags)||value.tags.length>30||!value.tags.every(validLabel))fail();
  const normalized=value.tags.map(x=>x.normalize("NFKC").toLowerCase());
  if(new Set(normalized).size!==normalized.length)fail();
  return Object.freeze({collection:value.collection,favorite:value.favorite,tags:Object.freeze(value.tags.slice())});
 }
 function parse(raw){
  let p;try{p=JSON.parse(raw)}catch{fail()}
  if(!p||!validDate(p.localDate)||typeof p.text!=="string"||!p.text.trim()||p.text.length>20000)fail();
  if(p.format===1&&Object.keys(p).length===3)return Object.freeze({localDate:p.localDate,text:p.text,...defaults(),signature:null});
  if(p.format===2&&Object.keys(p).length===4&&Object.hasOwn(p,"organisation"))return Object.freeze({localDate:p.localDate,text:p.text,...organise(p.organisation),signature:null});
  if(p.format===3&&Object.keys(p).length===5&&Object.hasOwn(p,"organisation")&&Object.hasOwn(p,"signature")&&typeof signatureExperiences?.validate==="function")return Object.freeze({localDate:p.localDate,text:p.text,...organise(p.organisation),signature:signatureExperiences.validate(p.signature,p.localDate)});
  fail();
 }
 const same=(a,b)=>a&&b&&["version","algorithm","vaultId","entryId","revision","keyVersion","iv","ciphertext"].every(k=>a[k]===b[k]);
 async function read(entryId){
  const a=authority();
  if(!id(entryId))fail();
  const envelope=store.get(entryId);
  const p=parse(await openPayload(scope(a,entryId,envelope.revision,envelope.keyVersion),envelope));
  authority();
  if(!same(envelope,store.get(entryId)))fail();
  return Object.freeze({id:entryId,revision:envelope.revision,approvedRevision:envelope.revision,phase:"approved",localDate:p.localDate,text:p.text,collection:p.collection,favorite:p.favorite,tags:p.tags,signature:p.signature});
 }
 function begin({entryId,expectedRecordVersion=0,localDate,organisation,signature}={}){
  const a=authority(true);
  if(!id(entryId)||!version(expectedRecordVersion)||!version(expectedRecordVersion+1)||!validDate(localDate))fail();
  // Bind the entire organisation selection to this draft before any review.
  const metadata=organisation===undefined?null:organise(organisation);
  if(signature!==undefined&&(metadata===null||typeof signatureExperiences?.validate!=="function"))fail();
  const special=signature===undefined?null:signatureExperiences.validate(signature,localDate);
  let state=start(),busy=false,finished=false;
  const close=()=>{state=null;finished=true;};
  const action=event=>{
   authority(true);
   if(finished||busy||event?.type==="handoff")fail();
   if(event?.type==="discard"){close();return Object.freeze({phase:"closed"});}
   state=transition(state,event);
   return Object.freeze({phase:state.phase,draftRevision:state.revision,text:state.text,localDate,organisation:metadata??defaults(),signature:special});
  };
  const save=async draftRevision=>{
   authority(true);
   if(finished||busy)fail();
   const approved=transition(state,{type:"handoff",revision:draftRevision});
   // The date is fixed when the draft is opened. Draft revision and record version are distinct.
   const payload=JSON.stringify(special!==null?{format:3,localDate,text:approved.text,organisation:metadata,signature:special}:metadata===null?{format:1,localDate,text:approved.text}:{format:2,localDate,text:approved.text,organisation:metadata});
   if(payload.length>20000)fail();
   busy=true;
   try{
    const nextVersion=expectedRecordVersion+1;
    const envelope=await sealPayload(scope(a,entryId,nextVersion),payload);
    authority(true);
    if(finished)fail();
    const result=store.put({entryId,expectedRevision:expectedRecordVersion,envelope});
    close();return Object.freeze({entryId,recordVersion:result.revision});
   }catch{close();fail()}
  };
  return Object.freeze({action,save,discard:close});
 }
 async function collect(ids,includePrivate=false){
  authority();
  if(!Array.isArray(ids)||ids.length>100||ids.some(x=>!id(x))||new Set(ids).size!==ids.length)fail();
  const records=[];
  for(const entryId of ids){const e=await read(entryId);records.push(includePrivate?e:Object.freeze({id:e.id,revision:e.revision,approvedRevision:e.approvedRevision,phase:e.phase,localDate:e.localDate}));}
  authority();
  // Recheck every version after asynchronous decryption. Not a transactional snapshot.
  for(const e of records)if(store.get(e.id).revision!==e.revision)fail();
  return Object.freeze(records);
 }
 async function history({ids,from,to}={}){
  const entries=await collect(ids);authority();
  return buildHistory({unlocked:true,entries,from,to});
 }
 async function weekly({weekStart,selectedIds}={}){
  const entries=await collect(selectedIds);authority();
  return buildWeeklyPreview({weekStart,entries,selectedIds});
 }
 async function reportSource({weekStart,selectedIds}={}){
  const a=authority();
  if(!Array.isArray(selectedIds))fail();
  const selection=Object.freeze(selectedIds.slice());
  const entries=await collect(selection);authority();
  buildWeeklyPreview({weekStart,entries,selectedIds:selection});
  return Object.freeze({unlocked:true,sessionId:a.sessionId,weekStart,selectedIds:selection,entries});
 }
 async function memories({selectedIds,anchor,query="",favoritesOnly=false,collection=null,tag=null,mode="all",limit=50,confirmed}={}){
  authority();if(typeof discoverMemories!=="function"||confirmed!==true||!Array.isArray(selectedIds))fail();
  const selection=Object.freeze(selectedIds.slice());
  const entries=await collect(selection,true);authority();
  return discoverMemories({unlocked:true,entries,selectedIds:selection,anchor,query,favoritesOnly,collection,tag,mode,limit});
 }
 async function period({selectedIds,anchor,period}={}){
  authority();if(typeof buildPeriod!=="function"||!Array.isArray(selectedIds))fail();
  const selection=Object.freeze(selectedIds.slice());const entries=await collect(selection);authority();
  return buildPeriod({unlocked:true,entries,selectedIds:selection,anchor,period});
 }
 async function signatures({selectedIds,anchor,kind=null,dueOnly=false,confirmed,limit=50}={}){
  authority();if(typeof signatureExperiences?.discover!=="function"||confirmed!==true||!Array.isArray(selectedIds))fail();
  const selection=Object.freeze(selectedIds.slice());const entries=await collect(selection,true);authority();
  return signatureExperiences.discover({unlocked:true,entries,selectedIds:selection,anchor,kind,dueOnly,confirmed,limit});
 }
 async function keepsakeSource({selectedIds}={}){
  const a=authority();if(!Array.isArray(selectedIds))fail();
  const selection=Object.freeze(selectedIds.slice());const entries=await collect(selection,true);authority();
  return Object.freeze({unlocked:true,sessionId:a.sessionId,entries:Object.freeze(entries.map(e=>Object.freeze({id:e.id,revision:e.revision,approvedRevision:e.approvedRevision,phase:e.phase,localDate:e.localDate,text:e.text})))});
 }
 return Object.freeze({begin,read,history,weekly,reportSource,memories,period,signatures,keepsakeSource,lock});
}
