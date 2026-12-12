// Fictional-only local monthly export fixture.
import {createPeriodSession} from './period-session.mjs';
import {createJournalReview} from './journal-review.mjs';
const entries=[{entry:'opaque-a',day:'2026-12-07',text:'Fictional memory: I made time for a quiet morning. Café, gratitude & a little hope.'},{entry:'opaque-b',day:'2026-12-12',text:'Fictional memory: <script>literal words</script>\nI celebrated a small victory.'},{entry:'opaque-c',day:'2026-12-21',text:'PRIVATE_UNSELECTED_SENTINEL'}];
let unlocked=true;
const client={state:()=>({locked:!unlocked}),lock(){unlocked=false;},list:async()=>({entries,nextCursor:null})};
const model=createJournalReview({client,account:'fictional',active:()=> 'fictional'});await model.load();
const s=createPeriodSession({model,isUnlocked:()=>unlocked});s.choose('month','2026-12-01');s.select('opaque-a',true);s.select('opaque-b',true);s.personalize('Fictional sample for product quality assurance.');s.reviewPrint();s.approvePrint(true);process.stdout.write(s.handoffPrint(true));
