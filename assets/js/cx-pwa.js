// Register existing service worker; no change to cache or protected routes.
if('serviceWorker' in navigator && window.isSecureContext) window.addEventListener('load',()=>{navigator.serviceWorker.register('/sw.js').catch(()=>{});},{once:true});
