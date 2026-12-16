import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync('finance-design-preview.html','utf8');
const shell=readFileSync('assets/js/finance-operational-shell.js','utf8');
const middleware=readFileSync('functions/_middleware.js','utf8');
for(const title of ['Executive overview','Payment register','Bank reconciliation','Access & audit','Automation & AI'])assert.ok(html.includes(title),title);
for(const id of ['invoices','reporting','assistant','analytics'])assert.ok(html.includes('id="'+id+'"'),id);
assert.ok(html.includes('finance-operational-shell.js'));
assert.ok(html.includes('Verified source connection required.'));
assert.ok(shell.includes('Verified source not connected'));
assert.ok(shell.includes('b.disabled=true'));
assert.ok(html.includes('disabled>Process payment · unavailable'));
assert.ok(html.includes('requires secure login'));
assert.ok(html.includes('never approve refunds'));
assert.ok(middleware.includes('(?:finance|owner-finance|admin-finance)'));
assert.ok(!/<form\b/i.test(html));
assert.ok(!/finance-(design|analytics|reporting|assistant)-preview\.js/.test(html),'No synthetic preview scripts on operational page');
console.log('PASS: operational Finance shell, unavailable source states, disabled actions and finance deny guard');

assert.ok(shell.includes("Registration counts unavailable — owner session or source not available."));
assert.ok(shell.includes("Unavailable — authorised ledger source not verified. Last attempted '+new Date().toISOString()"));
assert.ok(html.includes('id="finance-owner-state" role="status" aria-live="polite"'));
assert.ok(html.includes('id="finance-owner-signin" href="/plus-account.html#login"'));

const vm=await import('node:vm');
const marker=shell.indexOf("KINDELORA · Customer performance");
const source=shell.slice(shell.lastIndexOf("(()=>{'use strict';",marker),shell.indexOf("\n})();",marker)+6);
function node(tag='div'){
 const n={tagName:tag.toUpperCase(),children:[],textContent:'',hidden:false,disabled:false,style:{},events:{},append(...a){this.children.push(...a)},prepend(...a){this.children.unshift(...a)},replaceChildren(...a){this.children=a;this.textContent=''},setAttribute(){},addEventListener(k,f){(this.events[k]??=[]).push(f)},fire(k){for(const f of this.events[k]??[])f()},focus(){},showModal(){this.open=true},close(){this.open=false;this.fire('close')}};
 return n;
}
const row=(record,owner,enabled,verified,paid_through)=>({record,owner,enabled,verified,paid_through});
const fixture={ok:true,source:'members',asOf:'2026-12-07T12:00:00Z',counts:{total:5,non_owner_enabled:3,non_owner_verified:2},accounts:[row(1,true,true,true,true),row(2,false,true,true,true),row(3,false,true,true,false),row(4,false,true,false,false),row(5,false,false,true,true)]};
const tick=()=>new Promise(r=>setImmediate(r));
async function exercise(data,httpStatus=data===null?503:200){
 const ids=Object.fromEntries(['overview','business','finance-detail','finance-detail-title','finance-detail-context','finance-detail-total','finance-detail-head','finance-detail-body','finance-detail-x','finance-owner-state','finance-owner-signin'].map(id=>[id,node()]));
 ids.business.value='KIN';const doc=node();doc.createElement=node;doc.getElementById=id=>ids[id];const win=node();
 let response=data,status=httpStatus;vm.runInNewContext(source,{document:doc,window:win,fetch:async()=>({status,ok:status===200,json:async()=>response}),setInterval(){},Date});
 await tick();
 const section=ids.overview.children[0],grid=section.children[1],metrics=Object.fromEntries(grid.children.map(c=>[c.children[0].textContent,c.children[1]]));
 return {ids,doc,metrics,refresh:section.children[3].children[0],setResponse:(v,s=v===null?503:200)=>{response=v;status=s}};
}
let ctx=await exercise(fixture);
assert.equal(ctx.metrics['Email verification rate'].textContent,'66.7%');
assert.equal(ctx.metrics['Paid membership share'].textContent,'50.0%');
ctx.metrics['Paid membership share'].fire('click');
assert.equal(ctx.ids['finance-detail-total'].textContent,'50.0% · 1 of 2 accounts');
assert.equal(ctx.ids['finance-detail-body'].children.length,2);
ctx.doc.hidden=true;ctx.doc.fire('visibilitychange');
assert.equal(ctx.metrics['Paid membership share'].textContent,'—');
assert.equal(ctx.ids['finance-detail'].open,false);
ctx.doc.hidden=false;ctx.setResponse(null);ctx.doc.fire('visibilitychange');await tick();
assert.equal(ctx.metrics['Email verification rate'].textContent,'—');
assert.equal(ctx.metrics['Paid membership share'].disabled,true);
ctx=await exercise({...fixture,accounts:fixture.accounts.slice(0,4)});
assert.equal(ctx.metrics['Paid membership share'].textContent,'—');
ctx=await exercise({...fixture,counts:{total:1,non_owner_enabled:0,non_owner_verified:0},accounts:[fixture.accounts[0]]});
assert.equal(ctx.metrics['Email verification rate'].textContent,'—');
assert.equal(ctx.metrics['Paid membership share'].disabled,true);
console.log('PASS: verified account ratios, owner/disabled exclusion, drilldown, zero denominator, malformed source and visibility invalidation');

assert.equal(ctx.ids['finance-owner-state'].textContent.startsWith('Owner access verified.'),true);
assert.equal(ctx.ids['finance-owner-signin'].hidden,true);
for(const [status,expected] of [[401,'Sign in required.'],[403,'The signed-in account is not authorised'],[503,'The registration source is unavailable.'],[500,'Owner access not confirmed.']]){
 const page=await exercise(null,status);
 assert.ok(page.ids['finance-owner-state'].textContent.startsWith(expected));
 assert.equal(page.ids['finance-owner-signin'].hidden,false);
 for(const metric of Object.values(page.metrics)){assert.equal(metric.textContent,'—');assert.equal(metric.disabled,true);}
}
const malformed=await exercise({ok:true,source:'wrong'},200);
assert.ok(malformed.ids['finance-owner-state'].textContent.startsWith('Owner access not confirmed.'));
assert.equal(malformed.ids['finance-owner-signin'].hidden,false);
const recovery=await exercise(null,401);
recovery.setResponse(fixture,200);recovery.refresh.fire('click');await tick();
assert.ok(recovery.ids['finance-owner-state'].textContent.startsWith('Owner access verified.'));
assert.equal(recovery.ids['finance-owner-signin'].hidden,true);
recovery.doc.hidden=true;recovery.doc.fire('visibilitychange');
assert.ok(recovery.ids['finance-owner-state'].textContent.startsWith('Owner access not confirmed.'));
assert.equal(recovery.ids['finance-owner-signin'].hidden,false);
console.log('PASS: owner access messages, direct secure sign-in, independent source errors, access recovery and privacy reset');

// Exercise the conversion panel in a minimal DOM with controlled asynchronous responses.
const funnelScript=readFileSync('assets/js/finance-customer-funnel.mjs','utf8').replaceAll('export function ','function ');
function element(tag='div'){
 const e=node(tag);e.insertBefore=(child,before)=>e.children.splice(e.children.indexOf(before),0,child);e.after=()=>{};return e;
}
const flush=async()=>{await tick();await tick();};
const panel=element(),business=element('select'),doc=element(),win=element();
business.value='KIN';doc.querySelector=()=>panel;doc.getElementById=id=>id==='business'?business:null;doc.createElement=element;
let inserted,requests=0,routeStatus=401;
panel.after=s=>{inserted=s;};
vm.runInNewContext(funnelScript,{document:doc,window:win,fetch:async()=>{requests++;return {ok:false,status:routeStatus,json:async()=>({})};},AbortController,Date});
await flush();
const descendants=e=>[e,...e.children.flatMap(descendants)];
const statusNode=()=>descendants(inserted).find(n=>n.textContent.includes('registration cohort')&&n.tagName==='P');
const metricNodes=()=>descendants(inserted).filter(n=>n.className==='metric');
assert.equal(requests,4);
assert.ok(statusNode().textContent.startsWith('Sign in with the verified owner'));
assert.ok(metricNodes().every(n=>n.textContent==='—'));
routeStatus=403;business.fire('change');await flush();
assert.ok(statusNode().textContent.includes('not authorised'));
routeStatus=503;business.fire('change');await flush();
assert.ok(statusNode().textContent.includes('source not yet available'));
assert.ok(metricNodes().every(n=>n.textContent==='—'));
business.value='VEL';business.fire('change');await flush();
assert.equal(inserted.hidden,true);
assert.equal(requests,12);
doc.hidden=true;doc.fire('visibilitychange');business.value='KIN';business.fire('change');await flush();
assert.equal(requests,12);
doc.hidden=false;doc.fire('visibilitychange');await flush();
assert.equal(requests,16);
assert.equal(inserted.hidden,false);
assert.ok(metricNodes().every(n=>n.textContent==='—'));
console.log('PASS: funnel auto-refresh, distinct guest/non-owner/unavailable states, business isolation and hidden-tab suppression');
