// Local review coordinator. No speech engine, persistence, download or external sharing.
import {createNarrationReview} from './period-summary.mjs';
import {createPrintReview} from './print-review.mjs';
import {suggestDigest} from './reflection-digest.mjs';
export function createPeriodSession({model,isUnlocked}){
 let period=null,ids=[],note='',title='',revision=0,digest=null;const listeners=new Set();
 function current(){if(isUnlocked()!==true||!period)throw Error('Review unavailable');return model.period(period.kind,period.start,ids);}
 const fingerprint=r=>JSON.stringify([r.kind,r.start,r.end,r.entryCount,r.daysWritten,r.selected]);
 function digestText(r){if(!digest)return null;if(digest.source!==fingerprint(r)){invalidate();digest=null;throw Error('Reflection changed; review again');}return digest.text;}
 const report=()=>{const r=current(),d=digestText(r);const narration=d===null?r.narration+(note.trim()?'\n\nMy reflection. '+note:''):[title+'.','From '+r.start+' to '+r.end+'.','Personal reflection draft based on selected loaded entries.',d].join('\n\n');return {...r,narration};};
 const narration=createNarrationReview({getReport:report,isUnlocked});
 const printable=createPrintReview({getSelection:()=>{const r=current();digestText(r);return r;},isUnlocked});
 function invalidate(){revision++;narration.lock();printable.lock();for(const fn of listeners)fn();}
 function lock(){invalidate();period=null;ids=[];note='';title='';digest=null;model.lock();}
 return Object.freeze({lock,revision:()=>revision,onInvalidate(fn){if(typeof fn!=='function')throw Error('Invalid listener');listeners.add(fn);return ()=>listeners.delete(fn);},
  choose(kind,start){if(isUnlocked()!==true)throw Error('Journal locked');const r=model.period(kind,start,[]);invalidate();period={kind,start};ids=[];note='';digest=null;title=kind==='week'?'My Week in Reflection':'My Month in Reflection';return r;},
  select(entry,include){const r=current();if(typeof include!=='boolean'||!r.candidates.some(e=>e.entry===entry))throw Error('Invalid selection');const next=new Set(ids);include?next.add(entry):next.delete(entry);model.period(period.kind,period.start,[...next]);invalidate();ids=[...next];digest=null;return report();},
  personalize(value){current();if(typeof value!=='string'||value.length>2000)throw Error('Invalid reflection');invalidate();note=value;digest=null;return report();},
  suggestDigest(){return suggestDigest(current());},
  useDigest(value){const r=current();if(!r.selected.length||typeof value!=='string'||!value.trim()||value.length>1600)throw Error('Invalid reflection draft');invalidate();digest={source:fingerprint(r),text:value};return report();},
  clearDigest(){current();invalidate();digest=null;return report();},
  report,
  reviewNarration(){return narration.review();},approveNarration(confirmed){return narration.approve(confirmed);},handoffNarration(confirmed){return narration.handoff(confirmed);},
  reviewPrint(){const r=current(),d=digestText(r);return printable.review({title,note:d===null?note:'Personal reflection draft (reviewed by member before export):\n'+d});},approvePrint(confirmed){return printable.approve(confirmed);},handoffPrint(confirmed){return printable.print(confirmed);}
 });
}
