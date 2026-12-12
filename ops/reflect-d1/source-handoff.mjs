// Unmounted Phase 2A source-origin adapter. Trusted server-only dependencies required.
// Does not issue a vault session or copy any member cookie/pepper to another origin.
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const realId=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x)&&!x.startsWith('wellbeing-prod-qa-');
function httpsOrigin(value){try{return typeof value==='string'&&value.startsWith('https://')&&new URL(value).origin===value;}catch{return false;}}
const reply=(status,data)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store, private','Pragma':'no-cache','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}});
const denied=status=>reply(status,{error:'Reflection access unavailable'});
async function challengeFrom(request){
 const reader=request.body?.getReader();if(!reader)throw Error('Missing body');
 const bytes=new Uint8Array(256);let length=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;if(length+value.length>bytes.length){await reader.cancel();throw Error('Too large');}bytes.set(value,length);length+=value.length;}
  const body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,length)));
  if(!body||Object.keys(body).join(',')!=='challenge'||!hex(body.challenge))throw Error('Invalid challenge');return body.challenge;
 }finally{bytes.fill(0);reader.releaseLock();}
}
export function createSourceHandoff({sourceOrigin,vaultOrigin,ready,member,verifyMemberPlusAccess,hasVault,issueCode,enabled=false}={}){
 const configured=enabled===true&&httpsOrigin(sourceOrigin)&&httpsOrigin(vaultOrigin)&&sourceOrigin!==vaultOrigin&&[ready,member,verifyMemberPlusAccess,hasVault,issueCode].every(f=>typeof f==='function');
 return async function handle(request,env){
  if(!configured)return denied(503);
  try{
   const url=new URL(request.url);if(url.origin!==sourceOrigin||url.pathname!=='/api/member/reflect-handoff'||url.search)return denied(404);
   if(request.method!=='POST')return denied(405);
   const site=request.headers.get('sec-fetch-site');
   if(request.headers.get('origin')!==sourceOrigin||(site!==null&&site!=='same-origin')||request.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return denied(403);
   if(ready(env)!==true)return denied(503);
   const user=await member(request,env);if(!realId(user?.id)||typeof user.email_verified_at!=='string'||!user.email_verified_at)return denied(401);
   let challenge;try{challenge=await challengeFrom(request);}catch{return denied(400);}
   const access=await verifyMemberPlusAccess({env,verifiedIdentitySubject:user.id});
   // Existing owners retain authenticated access to their history after cancellation.
   // Journal service must enforce fresh write entitlement independently on every write.
   if(access?.entitled!==true){const exists=await hasVault(user.id);if(exists!==true)return denied(access?.reason==='not_entitled'&&exists===false?403:503);}
   const code=await issueCode({subject:user.id,challenge,origin:vaultOrigin});if(!hex(code))return denied(503);
   return reply(200,{code});
  }catch{return denied(503);}
 };
}
