// Shared KINDELORA session checks. A verified login is not a Plus entitlement.
export const reply=(body,status=200,extra={})=>new Response(JSON.stringify(body),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff",...extra}});
export const ready=env=>env?.MEMBER_AUTH_ENABLED==="true"&&!!env.DB&&typeof env.MEMBER_AUTH_PEPPER==="string"&&env.MEMBER_AUTH_PEPPER.length>=32;
export const hash=async text=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text))),x=>x.toString(16).padStart(2,"0")).join("");
export const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,"0")).join("");
export const tokenFrom=req=>(req.headers.get("cookie")||"").split(";").map(x=>x.trim()).find(x=>x.startsWith("kindelora_session="))?.slice(18)||"";
export const originOK=req=>req.headers.get("origin")===new URL(req.url).origin;
export const cookie=token=>"kindelora_session="+token+"; Path=/api; Secure; HttpOnly; SameSite=Strict; Max-Age=604800";
export const clearCookie="kindelora_session=; Path=/api; Secure; HttpOnly; SameSite=Strict; Max-Age=0";
// QA session hashes use a separate domain. Other member routes that independently
// check ordinary session hashes cannot accidentally accept these test sessions.
export const QA_SESSION_PREFIX='a9d8c62b4f7e1035';
export const qaSessionHash=(token,pepper)=>hash('kin-wellbeing-qa-session-v1:'+token+':'+pepper);
export async function member(req,env){
 const token=tokenFrom(req);
 if(!/^[a-f0-9]{64}$/.test(token))return null;
 const query=async digest=>env.DB.prepare("SELECT m.id,m.email_normalized,m.email_verified_at FROM member_sessions s JOIN members m ON m.id=s.member_id WHERE s.token_hash=? AND s.expires_at>? AND m.disabled_at IS NULL AND m.email_verified_at IS NOT NULL").bind(digest,new Date().toISOString()).first();
 const user=await query(await hash(token+env.MEMBER_AUTH_PEPPER));
 // Preserve the ordinary authentication path for all real members.
 if(user)return typeof user.id==='string'&&user.id.startsWith('wellbeing-prod-qa-')?null:user;
 if(!token.startsWith(QA_SESSION_PREFIX))return null;
 const url=new URL(req.url);
 const allowed=['/api/member/entitlement','/api/wellbeing/access','/api/wellbeing/catalogue','/api/wellbeing/session','/api/wellbeing/audio'];
 if(url.origin!=='https://kindelora.pages.dev'||req.method!=='GET'||!allowed.includes(url.pathname))return null;
 const qa=await query(await qaSessionHash(token,env.MEMBER_AUTH_PEPPER));
 if(typeof qa?.id!=='string'||!/^wellbeing-prod-qa-[0-9]{1,20}-[0-9]{1,6}-[0-9]{13}-[a-f0-9]{24}-(free|plus)$/.test(qa.id)||qa.email_normalized!==qa.id+'@example.invalid')return null;
 return qa;
}
