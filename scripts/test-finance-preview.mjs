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

for(const message of ['Registration counts unavailable — owner session or source not available.','Unavailable — authorised ledger source not verified.']) assert.ok(shell.includes(message+" Last attempted '+new Date().toISOString()"),message);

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
async function exercise(data){
 const ids=Object.fromEntries(['overview','business','finance-detail','finance-detail-title','finance-detail-context','finance-detail-total','finance-detail-head','finance-detail-body','finance-detail-x'].map(id=>[id,node()]));
 ids.business.value='KIN';const doc=node();doc.createElement=node;doc.getElementById=id=>ids[id];const win=node();
 let response=data;vm.runInNewContext(source,{document:doc,window:win,fetch:async()=>({ok:response!==null,json:async()=>response}),setInterval(){},Date});
 await tick();
 const section=ids.overview.children[0],grid=section.children[1],metrics=Object.fromEntries(grid.children.map(c=>[c.children[0].textContent,c.children[1]]));
 return {ids,doc,metrics,refresh:section.children[3].children[0],setResponse:v=>response=v};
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
