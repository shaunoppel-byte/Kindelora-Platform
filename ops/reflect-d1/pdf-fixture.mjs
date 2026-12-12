import {createPrintReview} from './print-review.mjs';
const entries=[{entry:'opaque-a',day:'2026-12-07',text:'Fictional memory: I made time for a quiet morning. Café, gratitude & a little hope.'},{entry:'opaque-b',day:'2026-12-12',text:'Fictional memory: <script>literal words</script>\nI celebrated a small victory.'}];
const kind=process.argv[2];
const selected=kind==='week'?entries:kind==='story'?[...entries,{entry:'opaque-c',day:null,text:'Fictional memory: A moment worth keeping.'}]:[{entry:'opaque-long',day:null,text:Array.from({length:180},(_,i)=>'Memory '+String(i+1).padStart(3,'0')+': A fictional reflection about gratitude and the small moments that matter.').join('\n')}];
const r=createPrintReview({getSelection:()=>({kind:kind==='week'?'week':'story',start:'2026-12-07',end:'2026-12-13',selected,unselected:'PRIVATE_UNSELECTED_SENTINEL'}),isUnlocked:()=>true});
r.review({title:kind==='week'?'A week of small joys':'The moments that made me',note:'Fictional sample for product quality assurance.'});r.approve(true);process.stdout.write(r.print(true));
