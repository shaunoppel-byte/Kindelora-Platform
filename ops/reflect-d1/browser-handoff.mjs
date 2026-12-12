// Unmounted browser protocol. Requires reviewed isolated HTTPS pages and a trusted opener.
// No secrets in URLs, storage or logs; source never receives the verifier.
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const origin=x=>{try{return typeof x==='string'&&x.startsWith('https://')&&new URL(x).origin===x;}catch{return false;}};
const exact=(x,fields)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===fields;
const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
const digest=async x=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(x))),b=>b.toString(16).padStart(2,'0')).join('');
const unavailable=()=>Error('Reflection access unavailable');
function validate(sourceOrigin,vaultOrigin){if(!origin(sourceOrigin)||!origin(vaultOrigin)||sourceOrigin===vaultOrigin)throw unavailable();}
async function post(fetcher,path,body,signal){const r=await fetcher(path,{method:'POST',credentials:'same-origin',mode:'same-origin',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal});if(r.status!==200||!r.headers.get('content-type')?.startsWith('application/json'))throw unavailable();return r.json();}
// Caller starts this synchronously from explicit user action; popup must remain the exact opened WindowProxy.
export function sourceHandoff({sourceOrigin,vaultOrigin,host,popup,fetcher,timeoutMs=45000}={}){
 validate(sourceOrigin,vaultOrigin);if(host?.location?.origin!==sourceOrigin||!popup||popup===host||typeof fetcher!=='function')throw unavailable();
 const controller=new AbortController();let state='waiting',timer;
 function finish(){if(state==='closed')return;state='closed';clearTimeout(timer);controller.abort();host.removeEventListener('message',receive);host.removeEventListener('pagehide',finish);}
 async function receive(event){if(state!=='waiting'||event.origin!==vaultOrigin||event.source!==popup)return;const m=event.data;if(!exact(m,'challenge,kind')||m.kind!=='reflect-challenge-v1'||!hex(m.challenge))return;
  state='issuing';try{const result=await post(fetcher,'/api/member/reflect-handoff',{challenge:m.challenge},controller.signal);if(state!=='issuing')return;if(!exact(result,'code')||!hex(result.code))throw unavailable();popup.postMessage({kind:'reflect-code-v1',code:result.code},vaultOrigin);}catch{/* generic failure; receiver times out */}finally{finish();}}
 host.addEventListener('message',receive);host.addEventListener('pagehide',finish);timer=setTimeout(finish,timeoutMs);return Object.freeze({cancel:finish});
}
// Receiver generates its own one-use verifier and redeems with a same-origin POST.
export async function vaultHandoff({sourceOrigin,vaultOrigin,host,fetcher,timeoutMs=45000}={}){
 validate(sourceOrigin,vaultOrigin);const opener=host?.opener;if(host?.location?.origin!==vaultOrigin||!opener||opener===host||typeof fetcher!=='function')throw unavailable();
 let verifier=random(),challenge=await digest(verifier);const controller=new AbortController();
 return new Promise((resolve,reject)=>{let state='waiting',timer;function finish(ok){if(state==='closed')return;state='closed';verifier='';challenge='';clearTimeout(timer);controller.abort();host.removeEventListener('message',receive);host.removeEventListener('pagehide',cancel);try{host.opener=null;}catch{}ok?resolve(true):reject(unavailable());}const cancel=()=>finish(false);
  async function receive(event){if(state!=='waiting'||event.origin!==sourceOrigin||event.source!==opener)return;const m=event.data;if(!exact(m,'code,kind')||m.kind!=='reflect-code-v1'||!hex(m.code))return;state='redeeming';try{const r=await post(fetcher,'/api/reflect/redeem',{code:m.code,verifier},controller.signal);if(state==='redeeming')finish(exact(r,'authenticated')&&r.authenticated===true);}catch{finish(false);}}
  host.addEventListener('message',receive);host.addEventListener('pagehide',cancel);timer=setTimeout(cancel,timeoutMs);try{opener.postMessage({kind:'reflect-challenge-v1',challenge},sourceOrigin);}catch{cancel();}
 });
}
