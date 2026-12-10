// Synthetic unlocked-client metadata projection only. Never send calendar dates or text to server storage.
export function buildSyntheticHistory({unlocked,entries,from,to}={}){
 const fail=()=>{throw Error("history unavailable")};
 const date=x=>{
  if(typeof x!=="string"||!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(x))fail();
  const n=Date.parse(x+"T00:00:00Z");
  if(!Number.isFinite(n)||new Date(n).toISOString().slice(0,10)!==x)fail();
  return n;
 };
 if(unlocked!==true||!Array.isArray(entries)||entries.length>10000||date(from)>date(to))fail();
 const seen=new Set(),days=new Map(),timeline=[];
 for(const e of entries){
  if(!e||typeof e.id!=="string"||!/^[A-Za-z0-9_-]{1,128}$/.test(e.id)||seen.has(e.id)||e.phase!=="approved"||!Number.isSafeInteger(e.revision)||e.revision<1||e.approvedRevision!==e.revision)fail();
  date(e.localDate);seen.add(e.id);
  if(e.localDate<from||e.localDate>to)continue;
  timeline.push(Object.freeze({id:e.id,revision:e.revision,localDate:e.localDate}));
  days.set(e.localDate,(days.get(e.localDate)||0)+1);
 }
 timeline.sort((a,b)=>a.localDate>b.localDate?-1:a.localDate<b.localDate?1:a.id<b.id?-1:a.id>b.id?1:0);
 return Object.freeze({timeline:Object.freeze(timeline),calendar:Object.freeze([...days.entries()].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([localDate,count])=>Object.freeze({localDate,count})))});
}
