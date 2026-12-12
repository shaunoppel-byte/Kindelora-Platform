// Fictional-only fixture; no real authentication, persistence or private data.
import {createJournalReview} from './journal-review.mjs';
import {createPeriodSession} from './period-session.mjs';
import {mountPeriodReview} from './period-review-ui.mjs';
let unlocked=true;
const client={state:()=>({locked:!unlocked}),lock(){unlocked=false;},list:async()=>({entries:[{entry:'a',day:'2026-12-07',text:'Fictional memory: a quiet morning. <script>literal words</script>'},{entry:'b',day:'2026-12-12',text:'Fictional memory: a small victory.'},{entry:'c',day:'2026-12-21',text:'Fictional memory: a month-end walk.'}],nextCursor:null})};
const model=createJournalReview({client,account:'fictional',active:()=> 'fictional'});
mountPeriodReview(document.getElementById('root'),{model,session:createPeriodSession({model,isUnlocked:()=>unlocked})});
