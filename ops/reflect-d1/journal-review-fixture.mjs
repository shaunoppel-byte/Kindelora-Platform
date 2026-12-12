// Fictional-only fixture; no real authentication, persistence or user input.
import {createJournalReview} from './journal-review.mjs';
import {mountReview} from './journal-review-ui.mjs';
let locked=false;
const client={state:()=>({locked}),lock(){locked=true;},async list(){return {entries:[{entry:'a',day:'2026-12-07',text:'Fictional <script>memory</script> 🌿'},{entry:'b',day:'2026-12-12',text:'A second fictional moment.'}],nextCursor:null};}};
mountReview(document.getElementById('root'),createJournalReview({client,account:'fictional',active:()=> 'fictional'}));
