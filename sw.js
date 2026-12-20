// Security patch: v27 rejects ambiguous encoded paths and purges legacy caches.
const CACHE="kindelora-launch-v37";
const ASSETS=["/","/index.html","/app.js","/affirmation-preview.js","/member-favourites.js","/member-favourites.css","/message-catalogue.json","/manifest.webmanifest","/icon.svg","/privacy.html","/terms.html","/offline.html","/assets/js/offline-retry.js","/assets/icon-maskable.svg","/assets/css/mobile-dock.css","/assets/css/cx-discovery.css","/assets/js/cx-deep-links.js"];
// Match the server middleware's fail-closed path policy, including encoded paths.
// Do not allow an offline cache to serve a path the origin would reject.
const journalPath=path=>/^\/(?:wellbeing\/reflect-journal(?:\.html)?\/?|assets\/js\/reflect-journal\.js|assets\/css\/reflect-journal\.css|api\/reflect(?:\/.*)?)$/i.test(path);
const classifyPath=raw=>{
  if (/%(?:2f|5c|25|00)/i.test(raw)) return 'invalid';
  let path;
  try { path=decodeURIComponent(raw); } catch { return 'invalid'; }
  if (/%(?:2f|5c|25|00)/i.test(path)) return 'invalid';
  if (journalPath(path)) return 'wellbeing-network';
  if (/^\/assets\/audio\/(?:heygen-speech-2|motivational-monday-2026-11-16-approved|motivational-monday-joanna)\.mp3$/i.test(path)||/^\/(?:api\/)?(?:plus|premium|members)(?:\/|$)/i.test(path)||/^\/assets\/(?:plus|premium|members)(?:\/|$)/i.test(path)) return 'protected';
  if (/^\/api\/wellbeing(?:\/|$)/i.test(path)||/^\/wellbeing\/(?:private-player|member-hub|private-session-client|recorded-session|catalogue-policy|member-entry|personal-library|sanctuary-greeting|narration-timeline|moment-discovery|guided-journeys|player-comfort|listening-collections|reflect|reflect-keepsake)(?:\.html|\.mjs)?$/i.test(path)) return 'wellbeing-network';
  return 'public';
};
self.addEventListener("install",event=>event.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting())));
// Dedicated application origin: purge every previous cache, even unknown legacy names.
// This preserves the original premium-exposure security contract.
async function purgeJournalCopies(){
 const cache=await caches.open(CACHE);
 const requests=await cache.keys();
 await Promise.all(requests.map(request=>{
  const url=new URL(request.url);
  if(url.origin!==self.location.origin)return;
  let path;
  try{path=decodeURIComponent(url.pathname);}catch{return;}
  if(journalPath(path))return cache.delete(request);
 }));
}
self.addEventListener("activate",event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(purgeJournalCopies).then(()=>self.clients.claim())));
// Never substitute a stale homepage for a failed navigation. Only the generic
// offline document is returned, with the original requested URL retained for retry.
const offlineNavigation=async()=>{
 try{
  const cache=await caches.open(CACHE),page=await cache.match("/offline.html");
  if(page)return new Response(await page.text(),{status:503,headers:{"Cache-Control":"no-store","Content-Type":"text/html; charset=utf-8","X-Content-Type-Options":"nosniff"}});
 }catch{}
 return new Response("KINDELORA is offline. Reconnect and try again.",{status:503,headers:{"Cache-Control":"no-store","Content-Type":"text/plain; charset=utf-8"}});
};
self.addEventListener("fetch",event=>{const req=event.request,url=new URL(req.url);if(url.origin!==self.location.origin||req.method!=="GET")return;const classification=classifyPath(url.pathname);if(classification==="invalid"){event.respondWith(Promise.resolve(new Response("Invalid request path.",{status:400,headers:{"Cache-Control":"no-store"}})));return;}// The safe checkout GET probe must reach Pages middleware; never intercept it with the offline PLUS guard.
// Exact server-owned GET routes must reach authenticated Pages handlers, never offline cache.
if(["/api/plus/status","/api/plus/sandbox-checkout","/api/plus/schema-readiness","/api/plus/subscription","/api/plus/entitlement","/api/plus/checkout"].includes(url.pathname))return;if(classification==="wellbeing-network"){event.respondWith(fetch(req,{cache:"no-store"}).catch(()=>req.mode==="navigate"?offlineNavigation():new Response("Wellbeing requires an online connection.",{status:503,headers:{"Cache-Control":"no-store"}})));return;}if(classification==="protected"){event.respondWith(Promise.resolve(new Response("PLUS content unavailable until membership verification.",{status:403,headers:{"Cache-Control":"no-store","Content-Type":"text/plain; charset=utf-8"}})));return;}if(req.mode==="navigate"){event.respondWith(fetch(req,{cache:"no-store"}).catch(offlineNavigation));return;}if(req.destination==="audio"||url.pathname.startsWith("/api/")||req.headers.has("Authorization"))return;event.respondWith(fetch(req).catch(()=>caches.open(CACHE).then(cache=>cache.match(req))));});
