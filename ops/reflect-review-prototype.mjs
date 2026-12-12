// Synthetic-only state machine; not authentication, persistence, encryption, or proof of playback.
// Trusted UI integration, server authorization, durable idempotency and vault review are separate release gates.
export function start(){return Object.freeze({phase:"draft",revision:0,text:"",review:null,approval:null})}
export function transition(state,event){
  if(!state || !event || typeof event.type!=="string") throw new Error("invalid transition");
  if(state.phase==="discarded"||state.phase==="handed-off") throw new Error("terminal state");
  if(event.type==="discard") return Object.freeze({phase:"discarded",revision:state.revision,text:"",review:null,approval:null});
  if(event.type==="edit"){
    if(typeof event.text!=="string"||event.text.length>20000||!Number.isSafeInteger(state.revision+1)) throw new Error("invalid draft");
    return Object.freeze({phase:"draft",revision:state.revision+1,text:event.text,review:null,approval:null});
  }
  if(event.revision!==state.revision || !state.text.trim()) throw new Error("stale or empty draft");
  if(event.type==="review"){
    if(!["read","listen"].includes(event.method)||event.completed!==true) throw new Error("review not acknowledged");
    return Object.freeze({...state,phase:"reviewed",review:event.method,approval:null});
  }
  if(event.type==="approve"){
    if(state.phase!=="reviewed"||event.confirmed!==true) throw new Error("explicit review and approval required");
    return Object.freeze({...state,phase:"approved",approval:state.revision});
  }
  if(event.type==="handoff"){
    if(state.phase!=="approved"||state.approval!==state.revision) throw new Error("unapproved draft");
    return Object.freeze({...state,phase:"handed-off"});
  }
  throw new Error("unknown transition");
}
