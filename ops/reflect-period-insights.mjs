// Synthetic unlocked-client projection; no persistence or transmission.
export function buildPeriodInsights({unlocked,entries,selectedIds,period,anchor}={}){
 const fail=()=>{throw Error("reflection period unavailable")};
 const date=x=>{if(typeof x!=="string"||!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(x))fail();const d=new Date(x+"T00:00:00Z");if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==x)fail();return d};
 const iso=d=>{const s=d.toISOString().slice(0,10);date(s);return s};
 const id=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
 if(unlocked!==true||!["week","month","quarter","year"].includes(period)||!Array.isArray(entries)||entries.length>10000||!Array.isArray(selectedIds)||selectedIds.length>10000||new Set(selectedIds).size!==selectedIds.length)fail();
 const a=date(anchor),y=a.getUTCFullYear(),m=a.getUTCMonth();let first,last;
 if(period==="week"){first=new Date(a);first.setUTCDate(a.getUTCDate()-((a.getUTCDay()+6)%7));last=new Date(first);last.setUTCDate(first.getUTCDate()+6)}
 else{const startMonth=period==="year"?0:period==="quarter"?Math.floor(m/3)*3:m;const months=period==="year"?12:period==="quarter"?3:1;first=new Date(Date.UTC(y,startMonth,1));last=new Date(Date.UTC(y,startMonth+months,0))}
 const from=iso(first),to=iso(last),byId=new Map(),days=new Map(),groups=new Map();
 for(const e of entries){if(!e||!id(e.id)||byId.has(e.id))fail();byId.set(e.id,e)}
 const dayCount=Math.round((last-first)/86400000)+1;
 for(let i=0;i<dayCount;i++){const d=new Date(first.getTime()+i*86400000);const s=iso(d),k=period==="week"?s:s.slice(0,7);if(!groups.has(k))groups.set(k,{count:0,activeDays:0})}
 for(const key of selectedIds){
  const e=byId.get(key);if(!id(key)||!e||e.phase!=="approved"||!Number.isSafeInteger(e.revision)||e.revision<1||e.approvedRevision!==e.revision)fail();
  date(e.localDate);if(e.localDate<from||e.localDate>to)fail();
  days.set(e.localDate,(days.get(e.localDate)||0)+1);
 }
 for(const [d,n] of days){const g=groups.get(period==="week"?d:d.slice(0,7));g.count+=n;g.activeDays++}
 return Object.freeze({period,from,to,entryCount:selectedIds.length,activeDays:days.size,calendarDays:dayCount,buckets:Object.freeze([...groups.entries()].map(([key,v])=>Object.freeze({key,...v})))});
}
