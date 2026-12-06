// Isolated sandbox only. Encryption uses a distinct operator-supplied 256-bit
// hex key; no fallback to session pepper or live merchant credentials.
const hex=b=>Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');
const bytes=h=>Uint8Array.from(h.match(/../g)||[],x=>parseInt(x,16));
const enc=new TextEncoder();
const ref=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{8,128}$/.test(s);
const uuid=s=>typeof s==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(s);
async function key(secret){
 if(typeof secret!=='string'||!/^[a-fA-F0-9]{64}$/.test(secret))throw Error('vault_unavailable');
 return crypto.subtle.importKey('raw',bytes(secret),'AES-GCM',false,['encrypt','decrypt']);
}
const aad=(reference,merchant)=>enc.encode('KIN-sandbox-trial-v1:'+reference+':'+merchant);
export async function sealSandboxToken({token,reference,merchant,secret}){
 if(!uuid(token)||!ref(reference)||!/^[0-9]{8,16}$/.test(merchant||''))throw Error('invalid_token');
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(reference,merchant)},await key(secret),enc.encode(token));
 return hex(iv)+':'+hex(new Uint8Array(cipher));
}
export async function openSandboxToken({sealed,reference,merchant,secret}){
 if(typeof sealed!=='string'||!/^[a-f0-9]{24}:[a-f0-9]{104}$/.test(sealed)||!ref(reference)||!/^[0-9]{8,16}$/.test(merchant||''))throw Error('invalid_vault_record');
 const [iv,cipher]=sealed.split(':');
 const token=new TextDecoder('utf-8',{fatal:true}).decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(iv),additionalData:aad(reference,merchant)},await key(secret),bytes(cipher)));
 if(!uuid(token))throw Error('invalid_token');return token;
}
