// Synthetic metadata contract; not integrated storage or an authenticated boundary.
export function discoverJournalMemories({unlocked,entries,anchor,selectedIds,query="",favoritesOnly=false,collection=null,tag=null,mode="all",limit=50}={}){
 const fail=()=>{throw Error("memory discovery unavailable")};
 const id=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
 const date=x=>{if(typeof x!=="string"||!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(x))fail();const d=new Date(x+"T00:00:00Z");if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==x)fail();return x};
 const label=x=>typeof x==="string"&&x.length>0&&x.length<=100;
 const norm=x=>x.normalize("NFKC").toLowerCase();
 if(unlocked!==true||!Array.isArray(entries)||entries.length>10000||!Array.isArray(selectedIds)||selectedIds.length>10000||new Set(selectedIds).size!==selectedIds.length||typeof query!=="string"||query.length>200||typeof favoritesOnly!=="boolean"||!["all","on-this-day"].includes(mode)||!Number.isSafeInteger(limit)||limit<1||limit>100||(collection!==null&&!label(collection))||(tag!==null&&!label(tag)))fail();
 date(anchor);const byId=new Map();for(const e of entries){if(!e||!id(e.id)||byId.has(e.id))fail();byId.set(e.id,e)}
 const q=norm(query.trim()),result=[];
 for(const key of selectedIds){
  const e=byId.get(key);
  if(!id(key)||!e||e.phase!=="approved"||!Number.isSafeInteger(e.revision)||e.revision<1||e.approvedRevision!==e.revision||typeof e.text!=="string"||e.text.length>20000||typeof e.favorite!=="boolean"||!label(e.collection)||!Array.isArray(e.tags)||e.tags.length>30||e.tags.some(t=>!label(t)))fail();
  date(e.localDate);
  if(e.localDate>anchor)continue;
  if(mode==="on-this-day"&&(e.localDate.slice(5)!==anchor.slice(5)||e.localDate.slice(0,4)>=anchor.slice(0,4)))continue;
  if(favoritesOnly&&!e.favorite)continue;
  if(collection!==null&&norm(e.collection)!==norm(collection))continue;
  if(tag!==null&&!e.tags.some(t=>norm(t)===norm(tag)))continue;
  if(q&&!norm([e.text,e.collection,...e.tags].join("\n")).includes(q))continue;
  result.push(Object.freeze({id:e.id,revision:e.revision,localDate:e.localDate}));
 }
 result.sort((a,b)=>a.localDate>b.localDate?-1:a.localDate<b.localDate?1:a.id<b.id?-1:a.id>b.id?1:0);
 return Object.freeze({total:result.length,items:Object.freeze(result.slice(0,limit))});
}
