import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const routes=['index.html','discover-products.html','discover-plus.html','wellbeing/reflect.html','wellbeing-start.html','my-kindelora.html','affirmation-library.html','motivational-monday.html','kindness-studio.html','seren-sample.html','special-moments.html','wellbeing/listening-collections.html','introducing-kindelora.html','experience-centre-preview.html','wellbeing/member-hub.html'];
test('all public product journeys expose the same five named destinations and decorative icons',()=>{
 for(const p of routes){
  const h=read(p),nav=h.match(/<nav class="kc-mobile-dock" aria-label="Quick navigation">([\s\S]*?)<\/nav>/g);
  assert.equal(nav?.length,1,p);
  const a=[...nav[0].matchAll(/<a href="([^"]+)"[^>]*><svg[^>]*aria-hidden="true"[^>]*>[\s\S]*?<\/svg><span>([^<]+)<\/span><\/a>/g)];
  assert.deepEqual(a.map(m=>[m[1],m[2]]),[['/','Home'],['/discover-products.html','Explore'],['/wellbeing/reflect.html','Reflect'],['/discover-plus.html','PLUS'],['/my-kindelora.html','My Space']],p);
  assert.equal([...nav[0].matchAll(/aria-current=/g)].length,1,p);
  assert.match(h,/kc-dock-page/);assert.match(h,/mobile-dock\.css/);
 }
});
test('dock has only one authoritative five-column mobile grid and safe-area space',()=>{
 const css=read('assets/css/mobile-dock.css'),discovery=read('assets/css/cx-discovery.css');
 assert.match(css,/grid-template-columns:repeat\(5,minmax\(0,1fr\)\)/);
 assert.match(css,/grid-auto-flow:column/);assert.match(css,/safe-area-inset-bottom/);
 assert.doesNotMatch(discovery,/kc-mobile-dock\s*\{[^}]*grid-template-columns/);
 assert.doesNotMatch(css,/repeat\(4,minmax/);
});
test('guest pricing, signup and payment routes are retained and member shortcuts default hidden',()=>{
 for(const p of routes.slice(0,3)){const h=read(p);assert.match(h,/class="[^"]*cx-guest-action[^"]*"/);assert.match(h,/class="[^"]*cx-member-action[^"]*" hidden/);assert.match(h,/href="\/plus-account.html#register"/);assert.match(h,/href="\/member-welcome.html#membership-state"/);}
 const index=read('index.html');assert.match(index,/href="\/wellbeing\/member-hub.html#sleep-sanctuary"/);assert.match(index,/reflect-signature-hero\.webp/);
 const css=read('assets/css/cx-discovery.css');assert.match(css,/\.cx-member-action\[hidden\]\{display:none!important\}/);assert.match(css,/\.kc-plus-visible \.cx-member-action\[hidden\]/);
});
test('legacy contextual links and protected checkout are not replaced by dock navigation',()=>{for(const p of routes.slice(-2)){const h=read(p);assert.match(h,/class="kc-context-shortcuts"/);assert.match(h,/data-kc-favourites=/);assert.match(h,/href="\/plus-account.html"/)}const experience=read('experience-centre-preview.html');assert.doesNotMatch(experience,/id="plus-checkout-button"/);assert.match(experience,/id="plus-checkout-panel"/);assert.match(experience,/href="\/discover-plus\.html"/);assert.match(read('plus-checkout.html'),/id="checkout-submit"[^>]*disabled/);});
