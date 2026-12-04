import {readFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {packageSix} from './final-release-readiness.mjs';
const root=process.env.RUNNER_TEMP;
if(!root||!process.env.WELLBEING_ACCEPTANCE_JSON)throw Error('Documented acceptance evidence unavailable');
const evidence=JSON.parse(process.env.WELLBEING_ACCEPTANCE_JSON);
const result=await packageSix(join(root,'wellbeing-exact-drafts'),evidence,join(root,'wellbeing-release-input'),join(root,'wellbeing-approved-package'));
if(result.sessions!==6||result.objects!==13)throw Error('Incomplete approved package');
console.log('PASS: private six-session package validated, 13 objects.');
