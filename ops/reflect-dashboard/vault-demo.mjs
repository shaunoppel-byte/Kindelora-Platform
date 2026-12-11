// Fictional-only onboarding. No real secrets or cryptography.
export function createVaultOnboardingDemo({makeVault}={}){
 const fail=()=>{throw Error("fictional vault preview unavailable")};
 if(typeof makeVault!=="function")fail();
 let active=true,busy=false,vault=makeVault(),view=Object.freeze({phase:"welcome",sampleCode:null,acknowledged:false}),epoch=0;
 const open=()=>{if(!active||busy)fail()};
 const snapshot=()=>active?Object.freeze({...view,busy}):Object.freeze({phase:"closed",sampleCode:null,acknowledged:false,busy:false});
 async function run(fn){open();busy=true;const e=epoch;try{const next=await fn();if(!active||e!==epoch)fail();view=Object.freeze(next);return snapshot()}finally{busy=false}}
 const prepare=()=>run(async()=>{if(view.phase!=="welcome")fail();const p=await vault.prepareEnrollment();if(p.recoveryCode!=="DEMO-ONLY-NOT-A-KEY")fail();return {phase:"confirm",sampleCode:p.recoveryCode,acknowledged:false}});
 const acknowledge=({confirmed}={})=>{open();if(view.phase!=="confirm"||typeof confirmed!=="boolean")fail();view=Object.freeze({...view,acknowledged:confirmed});return snapshot()};
 const confirm=()=>run(async()=>{if(view.phase!=="confirm"||!view.acknowledged)fail();await vault.confirmEnrollment({recoveryCode:view.sampleCode,confirmed:true});return {phase:"unlocked",sampleCode:null,acknowledged:false}});
 const cancel=()=>{open();if(view.phase!=="confirm")fail();vault.cancelEnrollment();view=Object.freeze({phase:"welcome",sampleCode:null,acknowledged:false});return snapshot()};
 const lock=()=>{open();if(view.phase!=="unlocked")fail();vault.lock();vault=makeVault();view=Object.freeze({phase:"locked",sampleCode:null,acknowledged:false});return snapshot()};
 const recover=({confirmed}={})=>run(async()=>{if(view.phase!=="locked"||confirmed!==true)fail();await vault.unlock({recoveryCode:"DEMO-ONLY-NOT-A-KEY"});return {phase:"unlocked",sampleCode:null,acknowledged:false}});
 const close=()=>{if(!active)return;active=false;epoch++;try{vault.lock()}finally{view=null}};
 return Object.freeze({prepare,acknowledge,confirm,cancel,lock,recover,close,snapshot});
}
export function createFictionalVaultFactory(makeFacade){
 // Actual facade lifecycle with fixed synthetic account and dependency doubles.
 // Not a crypto or database service: no raw keys, actual credentials or storage.
 let enrolled=false;
 return ()=>makeFacade({crypto:{},db:{},readAccount:()=>({authenticated:true,entitled:true,vaultId:"demo-vault",sessionId:"demo-session"}),
 makeStore:()=>({saveRecovery:()=>{if(enrolled)throw Error("sample already enrolled");enrolled=true},getRecovery:()=>{if(!enrolled)throw Error("sample not enrolled");return {}},lock:()=>{}}),
 makeJournal:()=>({lock:()=>{}}),provision:async()=>({recoveryCode:"DEMO-ONLY-NOT-A-KEY",vaultKey:{},record:{}}),recover:async(c,s,r,code)=>{if(code!=="DEMO-ONLY-NOT-A-KEY")throw Error("fictional recovery rejected");return {}},seal:async()=>{throw Error("not available")},open:async()=>{throw Error("not available")},journalDependencies:{}});
}
