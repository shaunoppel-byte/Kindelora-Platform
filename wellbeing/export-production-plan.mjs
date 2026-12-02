import {minimumLaunchBatch} from './launch-batch.mjs';
const id=process.argv[2];
const plan=minimumLaunchBatch().find(s=>s.id===id);
if(!plan)throw new Error('Unknown minimum launch session');
console.log(JSON.stringify(plan,null,2));
