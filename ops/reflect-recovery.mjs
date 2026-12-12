// Synthetic protocol candidate only. No account authentication, persistence or production key lifecycle.
const subtle=()=>globalThis.crypto.subtle;
const bytes=(v,n)=>v instanceof Uint8Array&&v.length===n;
const id=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
function aad(account,vault,epoch){
  if(!id(account)||!id(vault)||!Number.isSafeInteger(epoch)||epoch<1)throw Error('Invalid recovery binding');
  return new TextEncoder().encode(JSON.stringify(['reflect-recovery',1,account,vault,epoch]));
}
async function wrappingKey(secret){
  if(!bytes(secret,32))throw Error('Invalid recovery secret');
  return subtle().importKey('raw',secret,{name:'AES-GCM'},false,['wrapKey','unwrapKey']);
}
const params=(iv,additionalData)=>({name:'AES-GCM',iv,additionalData,tagLength:128});
export async function provisionRecovery(account,vault,epoch){
  const binding=aad(account,vault,epoch);
  const secret=crypto.getRandomValues(new Uint8Array(32));
  const iv=crypto.getRandomValues(new Uint8Array(12));
  try{
    const temporary=await subtle().generateKey({name:'AES-GCM',length:256},true,['encrypt','decrypt']);
    const wrapper=await wrappingKey(secret);
    const wrapped=new Uint8Array(await subtle().wrapKey('raw',temporary,wrapper,params(iv,binding)));
    const record={version:1,epoch,iv:[...iv],wrapped:[...wrapped]};
    const key=await recoverKey(secret,account,vault,epoch,record);
    return {secret,record,key};
  }catch(e){secret.fill(0);throw e;}
}
export async function recoverKey(secret,account,vault,epoch,record){
  const binding=aad(account,vault,epoch);
  const array=(x,n)=>Array.isArray(x)&&x.length===n&&Array.from(x).every(v=>Number.isInteger(v)&&v>=0&&v<=255);
  if(!record||Object.keys(record).sort().join(',')!=='epoch,iv,version,wrapped'||record.version!==1||record.epoch!==epoch||!array(record.iv,12)||!array(record.wrapped,48))throw Error('Invalid recovery record');
  const iv=Uint8Array.from(record.iv),wrapped=Uint8Array.from(record.wrapped);
  const wrapper=await wrappingKey(secret);
  try{return await subtle().unwrapKey('raw',wrapped,wrapper,params(iv,binding),{name:'AES-GCM',length:256},false,['encrypt','decrypt']);}
  catch{throw Error('Recovery unsuccessful');}
}
