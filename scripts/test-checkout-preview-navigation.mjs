import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const html=readFileSync('checkout-preview.html','utf8');
assert.match(html,/id="continue-checkout" href="\/plus-checkout\.html\?plan=monthly"/);
const elements=new Map();
for(const id of ['monthly','annual','continue-checkout','summary-plan','summary-price','summary-term','summary-total'])elements.set(id,{setAttribute(k,v){this[k]=v},addEventListener(k,fn){this[k]=fn}});
runInNewContext(readFileSync('checkout-preview.js','utf8'),{document:{getElementById:id=>elements.get(id)}});
for(const [id,price] of [['annual','$89.99 USD'],['monthly','$8.99 USD']]){
 elements.get(id).click();
 assert.equal(elements.get('continue-checkout').href,'/plus-checkout.html?plan='+id);
 assert.equal(elements.get('summary-total').textContent,price);
 assert.equal(elements.get(id)['aria-pressed'],'true');
 assert.equal(elements.get(id==='annual'?'monthly':'annual')['aria-pressed'],'false');
}
console.log('Checkout navigation regression passed');
