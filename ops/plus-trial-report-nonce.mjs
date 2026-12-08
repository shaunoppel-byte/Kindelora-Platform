// Staged D1-compatible atomic replay journal. Not connected to a live route.
// The DB binding must be a reviewed, authorised database. Never log inputs.
const validInt=n=>Number.isSafeInteger(n)&&n>=0;
export function createReportNonceConsumer({db,clock=()=>Date.now()}={}){
 return async function consumeNonce(nonce,issuedMs){
  try{
   const now=clock();
   if(typeof nonce!=='string'||!/^[a-f0-9]{32}$/.test(nonce)||!validInt(issuedMs)||!validInt(now)||issuedMs>now||now-issuedMs>300000)return false;
   // Atomic insert; no read-then-write, no update or replacement of old nonce.
   const r=await db.prepare('INSERT INTO plus_trial_report_transport_nonces (nonce,issued_ms,consumed_ms) VALUES (?,?,?) ON CONFLICT(nonce) DO NOTHING').bind(nonce,issuedMs,now).run();
   return r?.success===true&&r?.meta?.changes===1;
  }catch{return false;}
 };
}
