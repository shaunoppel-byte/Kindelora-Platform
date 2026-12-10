import {mountSyntheticPreview,createPreviewVoice} from "./reflect-preview-ui.mjs";
import {createVoiceJournalController} from "../reflect-voice-journal-controller.mjs";
import {start,transition} from "../reflect-review-prototype.mjs";
let state=start(),closed=false;
const draft={action:event=>{if(closed)throw Error("closed");state=transition(state,event);return Object.freeze({phase:state.phase,draftRevision:state.revision,text:state.text})},save:async revision=>{if(closed)throw Error("closed");transition(state,{type:"handoff",revision});state=null;closed=true;return Object.freeze({simulated:true})},discard:()=>{state=null;closed=true}};
mountSyntheticPreview(document,window,createVoiceJournalController({draft,makeVoice:createPreviewVoice}));