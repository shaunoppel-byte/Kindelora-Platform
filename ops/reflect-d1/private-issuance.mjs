// Unmounted staging candidate. Bind only to a private Worker entry point, never a public route.
// A trusted source service calls this boundary; a URL is not authentication.
const endpoint='https://reflect-issuance.invalid/rpc';
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x)&&!x.startsWith('wellbeing-prod-qa-')&&!x.startsWith('trial-qa-');
const originOK=x=>{try{return typeof x==='string'&&x.startsWith('https://')&&new URL(x).origin===x;}catch{return false;}};
const keys=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===k;
const reply=(status,data)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store, private'}});
async function read(body){const reader=body?.getReader();if(!reader)throw Error('Unavailable');const bytes=new Uint8Array(1024);let n=0;try{while(true){const {done,value}=await reader.read();if(done)break;if(n+value.length>bytes.length){await reader.cancel();throw Error('Unavailable');}bytes.set(value,n);n+=value.length;}return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,n)));}finally{bytes.fill(0);reader.releaseLock();}}
export function createPrivateIssuanceHandler({audience,sessions,hasVault,enabled=false}={}){
 const configured=enabled===true&&originOK(audience)&&typeof sessions?.issue==='function'&&typeof hasVault==='function';
 return async request=>{if(!configured)return reply(503,{error:'Unavailable'});
  try{if(request.url!==endpoint||request.method!=='POST'||request.headers.get('content-type')!=='application/json'||request.headers.has('cookie')||request.headers.has('authorization'))return reply(403,{error:'Unavailable'});
   const b=await read(request.body);if(!id(b?.subject))return reply(400,{error:'Unavailable'});
   if(b.operation==='exists'&&keys(b,'operation,subject')){const exists=await hasVault(b.subject);if(typeof exists!=='boolean')return reply(503,{error:'Unavailable'});return reply(200,{subject:b.subject,exists});}
   if(b.operation==='issue'&&keys(b,'challenge,operation,sourceRef,subject')&&hex(b.challenge)&&hex(b.sourceRef)){
    const code=await sessions.issue({subject:b.subject,challenge:b.challenge,sourceRef:b.sourceRef,origin:audience});if(!hex(code))return reply(503,{error:'Unavailable'});return reply(200,{code});}
   return reply(400,{error:'Unavailable'});
  }catch{return reply(503,{error:'Unavailable'});}};
}
export function createPrivateIssuanceClient({binding,audience,enabled=false}={}){
 async function call(body){if(enabled!==true||!originOK(audience)||typeof binding?.fetch!=='function'||!id(body.subject))return null;try{const r=await binding.fetch(new Request(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),redirect:'error'}));if(r.status!==200||r.headers.get('content-type')!=='application/json')return null;return await read(r.body);}catch{return null;}}
 return Object.freeze({async hasVault(subject){const r=await call({operation:'exists',subject});return keys(r,'exists,subject')&&r.subject===subject&&typeof r.exists==='boolean'?r.exists:null;},async issue({subject,sourceRef,challenge,origin}={}){if(origin!==audience||!hex(sourceRef)||!hex(challenge))throw Error('Unavailable');const r=await call({operation:'issue',subject,sourceRef,challenge});if(!keys(r,'code')||!hex(r.code))throw Error('Unavailable');return r.code;}});
}
