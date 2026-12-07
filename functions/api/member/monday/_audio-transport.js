// Called only after the existing Monday entitlement and edition gates.
const headers={'content-type':'audio/mpeg','cache-control':'private, no-store','vary':'Cookie','x-content-type-options':'nosniff','cross-origin-resource-policy':'same-origin','content-disposition':'inline','accept-ranges':'bytes'};
const deny=status=>new Response(null,{status,headers:{'cache-control':'private, no-store','vary':'Cookie','x-content-type-options':'nosniff'}});
const validSize=n=>Number.isSafeInteger(n)&&n>0;
export function parseRange(value,size){
 if(!validSize(size))return null;
 const m=/^bytes=(\d*)-(\d*)$/.exec(value);
 if(!m||(!m[1]&&!m[2]))return null;
 const a=m[1]?Number(m[1]):null,b=m[2]?Number(m[2]):null;
 if((a!==null&&!Number.isSafeInteger(a))||(b!==null&&!Number.isSafeInteger(b)))return null;
 const start=a===null?Math.max(0,size-b):a,end=a===null||b===null?size-1:Math.min(b,size-1);
 return start<size&&end>=start?{offset:start,length:end-start+1}:null;
}
export async function serveMondayAudio(store,key,request,headOnly){
 try{
  if(!store||typeof store.head!=='function'||typeof store.get!=='function')return deny(503);
  const meta=await store.head(key);
  if(!meta)return deny(404);
  if(!validSize(meta.size)||typeof meta.etag!=='string'||!meta.etag)return deny(503);
  if(headOnly)return new Response(null,{status:200,headers:{...headers,'content-length':String(meta.size)}});
  const range=request.headers.get('Range');
  if(range!==null){
   const part=parseRange(range,meta.size);
   if(!part)return new Response(null,{status:416,headers:{...headers,'content-range':'bytes */'+meta.size}});
   const obj=await store.get(key,{range:part,onlyIf:{etagMatches:meta.etag}});
   if(!obj?.body||obj.etag!==meta.etag||obj.size!==meta.size||obj.range?.offset!==part.offset||obj.range?.length!==part.length)return deny(503);
   return new Response(obj.body,{status:206,headers:{...headers,'content-range':'bytes '+part.offset+'-'+(part.offset+part.length-1)+'/'+meta.size,'content-length':String(part.length)}});
  }
  const obj=await store.get(key,{onlyIf:{etagMatches:meta.etag}});
  if(!obj?.body||obj.etag!==meta.etag||obj.size!==meta.size)return deny(503);
  return new Response(obj.body,{status:200,headers:{...headers,'content-length':String(meta.size)}});
 }catch{return deny(503);}
}
