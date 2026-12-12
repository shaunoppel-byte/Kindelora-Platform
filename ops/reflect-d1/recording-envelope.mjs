// Isolated binary envelope candidate. Trusted unlocked client supplies key and account.
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const maxAudio=8*1024*1024,maxText=60000;
const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
function aad(key,account,record){if(key?.type!=='secret'||key.extractable!==false||key.algorithm?.name!=='AES-GCM'||key.algorithm.length!==256||!id(account)||!id(record))throw Error('Invalid binding');return enc.encode(JSON.stringify(['reflect-recording',1,account,record]));}
export async function sealRecording(key,account,record,{text,audio,approved=false}={}){
 const binding=aad(key,account,record);
 if(approved!==true||typeof text!=='string'||!text.trim()||text.length>20000||!(audio instanceof Uint8Array)||audio.length<4||audio.length>maxAudio)throw Error('Invalid recording');
 const t=enc.encode(text);if(t.length>maxText||dec.decode(t)!==text)throw Error('Invalid text');
 const raw=new Uint8Array(4+t.length+audio.length);new DataView(raw.buffer).setUint32(0,t.length);raw.set(t,4);raw.set(audio,4+t.length);t.fill(0);
 const iv=crypto.getRandomValues(new Uint8Array(12));
 try{return {version:1,iv,ciphertext:new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:binding},key,raw))};}finally{raw.fill(0);}
}
export async function openRecording(key,account,record,e){
 const binding=aad(key,account,record);
 if(e?.version!==1||!(e.iv instanceof Uint8Array)||e.iv.length!==12||!(e.ciphertext instanceof Uint8Array)||e.ciphertext.length<25||e.ciphertext.length>4+maxText+maxAudio+16)throw Error('Invalid envelope');
 const raw=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:e.iv,additionalData:binding},key,e.ciphertext));
 try{const n=new DataView(raw.buffer).getUint32(0);if(n<1||n>maxText||raw.length-4-n<4||raw.length-4-n>maxAudio)throw Error('Invalid recording');const text=dec.decode(raw.subarray(4,4+n));if(!text.trim()||text.length>20000)throw Error('Invalid text');return {text,audio:raw.slice(4+n)};}finally{raw.fill(0);}
}
