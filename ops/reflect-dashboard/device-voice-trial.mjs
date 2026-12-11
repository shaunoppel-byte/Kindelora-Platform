// Engineering-only trial, no real member save.
export function createDeviceVoiceTrial({makeVoice,makeController,start,transition,environment}={}){
 const fail=()=>{throw Error("local device trial unavailable")};
 if(![makeVoice,makeController,start,transition,environment].every(f=>typeof f==="function"))fail();
 const language="en-US",phrase="A small moment of kindness can brighten the day.";
 let closed=false,busy=false,ready=false,probe=null,epoch=0,state=start(),checked=false,controller;
 const safe=()=>{if(closed||!environment()){close();fail()}};
 const draft={action:event=>{safe();state=transition(state,event);return Object.freeze({phase:state.phase,draftRevision:state.revision,text:state.text})},save:async()=>fail(),discard:()=>{state=null}};
 controller=makeController({draft,makeVoice});
 function close(){if(closed)return;closed=true;epoch++;ready=false;checked=false;busy=false;try{probe?.lock()}finally{probe=null;controller.lock()}}
 function snapshot(){if(closed)return Object.freeze({closed:true,busy:false,ready:false,checked:false,text:"",candidate:null,activity:null,phase:"closed"});safe();return Object.freeze({...controller.snapshot(),closed,busy,ready,checked})}
 const check=async()=>{safe();if(busy||controller.snapshot().activity)fail();busy=true;ready=false;const e=++epoch;
  try{probe=makeVoice();const result=await probe.available(language);safe();if(e!==epoch)fail();ready=result===true;checked=true;return ready}
  finally{probe?.lock();probe=null;if(e===epoch)busy=false}};
 const consent=o=>{safe();if(busy||o?.consent!==true||o?.stationary!==true||o?.sampleOnly!==true)fail()};
 const capture=o=>{consent(o);if(!ready)fail();return controller.capture({lang:language,consent:true,stationary:true})};
 const stop=()=>{safe();return controller.stopCapture()};
 const cancel=()=>{safe();if(busy)fail();return controller.cancelVoice()};
 const useSample=()=>{safe();if(busy)fail();return controller.edit(phrase)};
 const accept=mode=>{safe();if(busy)fail();return controller.acceptTranscript({mode,confirmed:true})};
 const discard=()=>{safe();return controller.discardTranscript()};
 const listen=o=>{consent(o);return controller.listen({lang:language,consent:true,stationary:true})};
 const read=()=>{safe();if(busy)fail();return controller.read({revision:controller.snapshot().draftRevision,confirmed:true})};
 const approve=()=>{safe();if(busy)fail();return controller.approve({revision:controller.snapshot().draftRevision,confirmed:true})};
 return Object.freeze({phrase,check,capture,stop,cancel,useSample,accept,discard,listen,read,approve,close,snapshot});
}
