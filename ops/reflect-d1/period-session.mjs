// Local review coordinator. No speech engine, persistence, download or external sharing.
import {createNarrationReview} from './period-summary.mjs';
import {createPrintReview} from './print-review.mjs';
export function createPeriodSession({model,isUnlocked}){
 let period=null,ids=[],note='',title='',revision=0;const listeners=new Set();
 function current(){if(isUnlocked()!==true||!period)throw Error('Review unavailable');return model.period(period.kind,period.start,ids);}
 const report=()=>{const r=current();return {...r,narration:r.narration+(note.trim()?'\n\nMy reflection. '+note:'')};};
 const narration=createNarrationReview({getReport:report,isUnlocked});
 const printable=createPrintReview({getSelection:current,isUnlocked});
 function invalidate(){revision++;narration.lock();printable.lock();for(const fn of listeners)fn();}
 function lock(){invalidate();period=null;ids=[];note='';title='';model.lock();}
 return Object.freeze({lock,revision:()=>revision,onInvalidate(fn){if(typeof fn!=='function')throw Error('Invalid listener');listeners.add(fn);return ()=>listeners.delete(fn);},
  choose(kind,start){if(isUnlocked()!==true)throw Error('Journal locked');const r=model.period(kind,start,[]);invalidate();period={kind,start};ids=[];note='';title=kind==='week'?'My Week in Reflection':'My Month in Reflection';return r;},
  select(entry,include){const r=current();if(typeof include!=='boolean'||!r.candidates.some(e=>e.entry===entry))throw Error('Invalid selection');const next=new Set(ids);include?next.add(entry):next.delete(entry);model.period(period.kind,period.start,[...next]);invalidate();ids=[...next];return report();},
  personalize(value){current();if(typeof value!=='string'||value.length>2000)throw Error('Invalid reflection');invalidate();note=value;return report();},
  report,
  reviewNarration(){return narration.review();},approveNarration(confirmed){return narration.approve(confirmed);},handoffNarration(confirmed){return narration.handoff(confirmed);},
  reviewPrint(){current();return printable.review({title,note});},approvePrint(confirmed){return printable.approve(confirmed);},handoffPrint(confirmed){return printable.print(confirmed);}
 });
}
