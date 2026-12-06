// Native browser-owned installation fallback for disposable Preview QA only.
export async function nativeCommand(cdp,method,params,timeout=45000){
 let timer;
 try{
  return await Promise.race([cdp.send(method,params),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Native PWA command timeout')),timeout);})]);
 }finally{clearTimeout(timer);}
}
function checkIdentity(manifestId){
 if(!/^https:\/\/[a-z0-9-]+\.kindelora\.pages\.dev\/$/.test(manifestId))throw Error('Unexpected Preview manifest identity');
}
export async function installNativePwa(cdp,manifestId){
 checkIdentity(manifestId);
 // Chrome documents repeated installation of the same manifest as idempotent.
 await nativeCommand(cdp,'PWA.install',{manifestId,installUrlOrBundleUrl:manifestId});
 const installed=await nativeCommand(cdp,'PWA.getOsAppState',{manifestId});
 if(!Number.isInteger(installed?.badgeCount)||!Array.isArray(installed?.fileHandlers))throw Error('Native OS app state unavailable');
 await nativeCommand(cdp,'PWA.changeAppUserSettings',{manifestId,displayMode:'standalone'});
}
export async function launchNativePwa(cdp,manifestId){
 checkIdentity(manifestId);
 const launched=await nativeCommand(cdp,'PWA.launch',{manifestId});
 if(typeof launched?.targetId!=='string'||!launched.targetId)throw Error('Native installed app target unavailable');
 return launched.targetId;
}
