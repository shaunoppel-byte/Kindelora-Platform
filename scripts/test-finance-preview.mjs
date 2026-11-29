import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const html=readFileSync('finance-design-preview.html','utf8');
const js=readFileSync('assets/js/finance-operational-shell.js','utf8');
const middleware=readFileSync('functions/_middleware.js','utf8');
for(const title of ['Executive overview','Payment register','Bank reconciliation','Invoices','Automation & AI','Owner-managed permissions'])assert.ok(html.includes(title),title);
for(const id of ['overview','invoices','analytics','reporting','assistant','finance-source-status'])assert.ok(html.includes('id="'+id+'"'),id);
assert.ok(!html.includes('DESIGN PREVIEW — NOT LIVE.'));
assert.ok(!html.includes('Synthetic demonstration data'));
assert.ok(!/finance-(design|analytics|reporting|assistant)-preview\.js/.test(html));
assert.ok(html.includes('finance-operational-shell.js'));
assert.ok(html.includes('disabled>Process payment · unavailable'));
assert.ok(html.includes('requires secure login'));
assert.ok(html.includes('never approve refunds'));
assert.ok(middleware.includes('(?:finance|owner-finance|admin-finance)'));
assert.ok(!/<form\b/i.test(html));
assert.ok(!/fetch\s*\(/.test(html));
for(const id of ['receipts','analytics-gross','report-gross'])assert.ok(html.includes('id="'+id+'">—'));
const code=js.slice(js.indexOf('/* Owner-authorized read-only receipts'));
assert.ok(code.startsWith('/* Owner-authorized'));
async function exercise(mode){
 const nodes=[];const make=()=>({textContent:'',disabled:false,setAttribute(){},append(){},addEventListener(){}});
 const table={before(){}},body={closest:()=>table};
 let called=0;
 const context={document:{getElementById:()=>body,createElement(){const n=make();nodes.push(n);return n;}},URLSearchParams,Intl,Date,fetch:async(url,opts)=>{
 called++;assert.ok(url.startsWith('/api/member/executive-receipts?'));assert.equal(opts.credentials,'same-origin');assert.equal(opts.cache,'no-store');
 const p=new URLSearchParams(url.split('?')[1]);
 if(mode==='network')throw Error('offline');
 if(mode==='denied')return {ok:false};
 return {ok:true,json:async()=>({ok:true,source:'verified_payfast_receipts',asOf:new Date().toISOString(),receipts:{brand:'KIN',currency:'ZAR',from:p.get('from'),to:p.get('to'),gross_minor:mode==='invalid'?null:mode==='zero'?0:12345,receipt_count:mode==='zero'?0:1}})};
 }};
 vm.runInNewContext(code,context);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(called,1);assert.equal(nodes[3].disabled,false);
 const status=nodes[2].textContent;
 if(['network','denied','invalid'].includes(mode))assert.match(status,/unavailable/);
 else {assert.match(status,/Refreshed/);assert.match(status,mode==='zero'?/0 verified receipts/:/1 verified receipts/);}
}
for(const mode of ['zero','positive','network','denied','invalid'])await exercise(mode);
console.log('PASS: operational finance shell, no demo data, deny guard and five mocked source scenarios');
