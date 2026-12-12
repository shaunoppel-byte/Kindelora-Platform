// Candidate private service binding only. Never mount this handler on a public route.
// The vault receives only an internal binding, not the member DB or auth pepper.
const endpoint='https://reflect-authority.invalid/rpc';
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x)&&!x.startsWith('wellbeing-prod-qa-')&&!x.startsWith('trial-qa-');
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const json=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store, private'}});
async function boundedJSON(body){const reader=body?.getReader();if(!reader)throw Error('Unavailable');const bytes=new Uint8Array(1024);let n=0;try{while(true){const {done,value}=await reader.read();if(done)break;if(n+value.length>bytes.length){await reader.cancel();throw Error('Unavailable');}bytes.set(value,n);n+=value.length;}return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,n)));}finally{bytes.fill(0);reader.releaseLock();}}
const keys=(x,expected)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===expected;
export function createPrivateAuthorityHandler({verifySourceSession,readEntitlement,enabled=false}={}){
 return async request=>{if(enabled!==true||typeof verifySourceSession!=='function'||typeof readEntitlement!=='function')return json(503,{error:'Unavailable'});
  try{if(request.url!==endpoint||request.method!=='POST'||request.headers.get('content-type')!=='application/json'||request.headers.has('cookie')||request.headers.has('authorization'))return json(403,{error:'Unavailable'});
   const b=await boundedJSON(request.body);if(!id(b?.subject))return json(400,{error:'Unavailable'});
   if(b.operation==='session'&&keys(b,'operation,sourceRef,subject')&&hex(b.sourceRef)){const s=await verifySourceSession({subject:b.subject,sourceRef:b.sourceRef});if(s?.active!==true||s.subject!==b.subject||s.sourceRef!==b.sourceRef||!Number.isSafeInteger(s.expires)||s.expires<=0)return json(403,{error:'Unavailable'});return json(200,{subject:b.subject,sourceRef:b.sourceRef,active:true,expires:s.expires});}
   if(b.operation==='entitlement'&&keys(b,'operation,subject')){const a=await readEntitlement(b.subject);if(a?.entitled!==true)return json(403,{error:'Unavailable'});return json(200,{subject:b.subject,verified:true,entitled:true});}
   return json(400,{error:'Unavailable'});
  }catch{return json(503,{error:'Unavailable'});}};
}
export function createPrivateAuthorityClient({binding,enabled=false}={}){
 async function call(body){if(enabled!==true||typeof binding?.fetch!=='function'||!id(body.subject))return null;try{const r=await binding.fetch(new Request(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),redirect:'error'}));if(r.status!==200||r.headers.get('content-type')!=='application/json')return null;return await boundedJSON(r.body);}catch{return null;}}
 return Object.freeze({async verifySourceSession({subject,sourceRef}={}){if(!hex(sourceRef))return null;const r=await call({operation:'session',subject,sourceRef});return keys(r,'active,expires,sourceRef,subject')&&r.active===true&&r.subject===subject&&r.sourceRef===sourceRef&&Number.isSafeInteger(r.expires)&&r.expires>0?r:null;},async verifyEntitlement(subject){const r=await call({operation:'entitlement',subject});return {subject,verified:keys(r,'entitled,subject,verified')&&r.subject===subject&&r.verified===true&&r.entitled===true?true:false,entitled:keys(r,'entitled,subject,verified')&&r.subject===subject&&r.verified===true&&r.entitled===true?true:false};}});
}
