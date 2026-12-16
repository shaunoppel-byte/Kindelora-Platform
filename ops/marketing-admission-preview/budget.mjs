// Preview-only candidate. One coordination atom for the KIN marketing point budget.
// No accounts, IPs, event payloads, request identifiers, or tracking records.
export const SCOPE='kin-marketing-admission-preview-v1';
const MINUTE=60_000, DAY=86_400_000;
const positive=(v,max)=>typeof v==='string'&&/^[1-9][0-9]*$/.test(v)&&Number.isSafeInteger(Number(v))&&Number(v)<=max?Number(v):null;
export function policyFrom(env){
 if(env?.KIN_ADMISSION_ENVIRONMENT!=='preview'||env.KIN_ADMISSION_ENABLED!=='true'||env.KIN_ADMISSION_CAPACITY_VERIFIED!=='true')return null;
 // Conservative candidate ceilings, not approved live allocations or account quotas.
 const minuteCap=positive(env.KIN_ADMISSION_MINUTE_CAP,20),dayCap=positive(env.KIN_ADMISSION_DAY_CAP,1000);
 return minuteCap&&dayCap&&minuteCap<=dayCap?{minuteCap,dayCap}:null;
}
const integer=(v,min=0)=>Number.isSafeInteger(v)&&v>=min;
const validPolicy=p=>p&&integer(p.minuteCap,1)&&p.minuteCap<=20&&integer(p.dayCap,p.minuteCap)&&p.dayCap<=1000;
const validClock=n=>integer(n,1)&&n<=8_640_000_000_000_000;
export const SCHEMA=`CREATE TABLE IF NOT EXISTS admission_budget(
 singleton INTEGER PRIMARY KEY CHECK(singleton=1),
 scope TEXT NOT NULL CHECK(scope='kin-marketing-admission-preview-v1'),
 minute_cap INTEGER NOT NULL CHECK(minute_cap BETWEEN 1 AND 20),
 day_cap INTEGER NOT NULL CHECK(day_cap BETWEEN minute_cap AND 1000),
 utc_minute INTEGER NOT NULL CHECK(utc_minute>=0),
 utc_day INTEGER NOT NULL CHECK(utc_day>=0),
 minute_count INTEGER NOT NULL CHECK(minute_count BETWEEN 0 AND minute_cap),
 day_count INTEGER NOT NULL CHECK(day_count BETWEEN minute_count AND day_cap),
 last_ms INTEGER NOT NULL CHECK(last_ms>0)
) STRICT;`;
export const READ='SELECT * FROM admission_budget WHERE singleton=1';
const WRITE='UPDATE admission_budget SET utc_minute=?,utc_day=?,minute_count=?,day_count=?,last_ms=? WHERE singleton=1 RETURNING singleton';
// Only an explicit isolated bootstrap may run this. No production or runtime
// route imports/calls it; missing state must remain unavailable.
export const SEED='INSERT INTO admission_budget(singleton,scope,minute_cap,day_cap,utc_minute,utc_day,minute_count,day_count,last_ms) VALUES(1,?,?,?,?,?,0,0,?)';
export function seedParameters(policy,now){
 if(!validPolicy(policy)||!validClock(now))throw Error('invalid bootstrap');
 return [SCOPE,policy.minuteCap,policy.dayCap,Math.floor(now/MINUTE),Math.floor(now/DAY),now];
}
export function nextReservation(row,policy,now){
 if(!validPolicy(policy)||!validClock(now)||!row||row.singleton!==1||row.scope!==SCOPE||row.minute_cap!==policy.minuteCap||row.day_cap!==policy.dayCap||!validClock(row.last_ms)||now<row.last_ms||
  row.utc_minute!==Math.floor(row.last_ms/MINUTE)||row.utc_day!==Math.floor(row.last_ms/DAY)||
  !integer(row.minute_count)||!integer(row.day_count)||row.minute_count>policy.minuteCap||row.day_count>policy.dayCap||row.minute_count>row.day_count)return {status:503};
 const minute=Math.floor(now/MINUTE),day=Math.floor(now/DAY);
 const mc=minute===row.utc_minute?row.minute_count:0,dc=day===row.utc_day?row.day_count:0;
 if(mc>=policy.minuteCap||dc>=policy.dayCap)return {status:429};
 return {status:204,values:[minute,day,mc+1,dc+1,now]};
}
// Real DO storage supplies transactionSync and sql.exec. No await inside the
// transaction; return approval only after the durable transaction succeeds.
// Denials perform no state writes. State is never auto-initialized or reset.
export function reserveAtomic(storage,policy,now){
 if(!validPolicy(policy)||!validClock(now)||typeof storage?.transactionSync!=='function'||typeof storage?.sql?.exec!=='function')return 503;
 try{
  return storage.transactionSync(()=>{
   const rows=storage.sql.exec(READ).toArray();
   if(rows.length!==1)return 503;
   const verdict=nextReservation(rows[0],policy,now);
   if(verdict.status!==204)return verdict.status;
   const updated=storage.sql.exec(WRITE,...verdict.values).toArray();
   if(updated.length!==1||updated[0].singleton!==1)throw Error('reservation not persisted');
   return 204;
  });
 }catch{return 503;}
}
