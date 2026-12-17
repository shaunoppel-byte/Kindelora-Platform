const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');

test('production smoke follows real redesigned journey and retains initial fail-closed checkout safeguards',async()=>{
 const {checks,checkCheckoutJourney}=await import('../scripts/smoke-production-premium.mjs');
 const home=checks.find(c=>c.path==='/'),plus=checks.find(c=>c.path==='/discover-plus.html'),checkout=checks.find(c=>c.path==='/plus-checkout.html?plan=monthly'),experience=checks.find(c=>c.path==='/experience-centre-preview.html'),annual=checks.find(c=>c.path==='/plus-checkout.html?plan=annual');
 assert.ok(home&&plus&&checkout&&checkout.checkoutDisabled);
 assert.deepEqual(checkCheckoutJourney(home,read('index.html')),[]);
 assert.deepEqual(checkCheckoutJourney(plus,read('discover-plus.html')),[]);
 const legacy=read('experience-centre-preview.html');assert.deepEqual(checkCheckoutJourney(experience,legacy),[]);assert.ok(checkCheckoutJourney(experience,legacy.replace('id="plus-checkout-panel"','id="missing-panel"')).length);assert.ok(checkCheckoutJourney(experience,legacy+'<button id="plus-checkout-button" disabled>Pay</button>').length);const page=read('plus-checkout.html');assert.deepEqual(checkCheckoutJourney(annual,page),[]);
 assert.deepEqual(checkCheckoutJourney(checkout,page),[]);
 assert.ok(checkCheckoutJourney(home,'<!-- <a href="/discover-plus.html">PLUS</a> -->').length);
 assert.ok(checkCheckoutJourney(plus,'<a href="https://example.invalid/">checkout</a>').length);
 for(const changed of [page.replace('id="checkout-submit"','id="missing-button"'),page.replace('id="checkout-submit" type="button" disabled','id="checkout-submit" type="button"'),page.replace('id="checkout-status" role="status"','id="checkout-status"'),page.replace('aria-describedby="checkout-status"','aria-describedby="missing-status"')])assert.ok(checkCheckoutJourney(checkout,changed).length,'unsafe fixture must fail');
 assert.equal(checks.filter(c=>c.status===403).length,21,'existing premium denial probes preserved');
 assert.ok(checks.some(c=>c.readinessContract));
 assert.ok(checks.some(c=>c.trialStatusGuard));
});
