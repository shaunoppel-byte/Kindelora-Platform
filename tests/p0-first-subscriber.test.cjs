const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const read=p=>fs.readFileSync(p,'utf8');
test('P0 acquisition page offers a real free reflection and exact existing checkout routes',()=>{const h=read('wellbeing-start.html');for(const phrase of ['BREATHE','SLEEP','RESET','MEDITATE','SOUNDSCAPES','DAILY CALM','$8.99 USD','$89.99 USD','Complimentary text reflection'])assert.ok(h.includes(phrase),phrase);assert.match(h,/href="\/plus-checkout.html\?plan=monthly"/);assert.match(h,/href="\/plus-checkout.html\?plan=annual"/);assert.match(h,/verified payment/);assert.doesNotMatch(h,/<audio|<form|<script|7.day free trial/i);assert.match(h,/href="\/wellbeing\/member-hub.html"/);});
test('P0 acquisition layout is responsive and links from public home',()=>{const h=read('index.html'),c=read('assets/css/wellbeing-start.css');assert.match(h,/href="\/wellbeing-start.html"/);assert.match(c,/@media\(max-width:700px\)/);assert.match(c,/min-height:48px/);assert.match(c,/prefers-reduced-motion/);});

test('P0 conversion hero presents price and membership action before free sample',()=>{const h=read('wellbeing-start.html'),c=read('assets/css/wellbeing-start.css');const hero=h.split('<section class="hero">')[1].split('</section>')[0];assert.match(h,/<img src="\/icon.svg"/);assert.match(hero,/\$8\.99 USD \/ month/);assert.match(hero,/\$89\.99 USD \/ year/);assert.match(hero,/href="#membership">Join KINDELORA PLUS/);assert.ok(hero.indexOf('Join KINDELORA PLUS')<hero.indexOf('Listen to SEREN · Free'));assert.match(h,/class="mobile-join"/);assert.match(c,/position:sticky/);assert.match(c,/safe-area-inset-bottom/);assert.equal((h.match(/id="membership"/g)||[]).length,1);});

test('P0 campaign paths mirror approved landing without tracking or price drift',()=>{const expected=read('wellbeing-start.html').replace('<title>','<link rel="canonical" href="https://kindelora.pages.dev/wellbeing-start"><title>');for(const channel of ['tiktok','facebook','instagram','whatsapp'])assert.equal(read('discover/'+channel+'/index.html'),expected);});

test('flat campaign routes mirror the canonical acquisition page',()=>{const expected=read('wellbeing-start.html').replace('<title>','<link rel="canonical" href="https://kindelora.pages.dev/wellbeing-start"><title>');for(const channel of ['tiktok','facebook','instagram','whatsapp'])assert.equal(read('discover-'+channel+'.html'),expected);});

test('P0 verified SEREN sample is discoverable without changing checkout or adding telemetry',()=>{const h=read('wellbeing-start.html'),home=read('index.html');assert.match(h,/href="\/seren-sample.html">Listen to SEREN · Free/);assert.match(h,/href="\/seren-sample.html">Listen free · 2 min/);assert.match(home,/href="\/seren-sample.html">Experience SEREN<small>A complimentary listening moment/);assert.doesNotMatch(h,/<audio|<script|<form/);});

test('P0 registration guidance explains original tab plan recovery and safe alternative',()=>{const h=read('plus-account.html'),account=read('plus-account.js'),delivery=read('functions/_lib/member-verification-delivery.js');const guidance=h.split('id="registration-next-steps"')[1].split('</div>')[0];assert.match(guidance,/return to this original tab and sign in/);assert.match(guidance,/another device or closed this tab/);assert.match(guidance,/href="#membership-plans"/);assert.match(guidance,/Creating an account is free/);assert.match(account,/const checkoutPlan=new URLSearchParams\(location.search\).get\('checkoutPlan'\)/);assert.ok(account.includes("'/plus-checkout.html?plan='+checkoutPlan"));assert.ok(delivery.includes("'/plus-account.html?verify='"));assert.match(h,/href="\/plus-checkout.html\?plan=monthly"/);assert.match(h,/href="\/plus-checkout.html\?plan=annual"/);});

test('P0 public share previews are branded, truthful and use existing same-origin art',()=>{
 const image='https://kindelora.pages.dev/assets/Lavender%20Lake%20Sunrise%20Serenity-5.png';
 assert.ok(fs.statSync('assets/Lavender Lake Sunrise Serenity-5.png').size<5*1024*1024);
 const png=fs.readFileSync('assets/Lavender Lake Sunrise Serenity-5.png');
 assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 const imageWidth=png.readUInt32BE(16),imageHeight=png.readUInt32BE(20);assert.equal(imageWidth,1672);assert.equal(imageHeight,941);
 for(const path of ['wellbeing-start.html','seren-sample.html',...['tiktok','facebook','instagram','whatsapp'].flatMap(c=>['discover-'+c+'.html','discover/'+c+'/index.html'])]){
  const h=read(path).split('</head>')[0];
  const fields={};for(const m of h.matchAll(/<meta (?:property|name)="((?:og|twitter):[^"]+)" content="([^"]*)">/g)){assert.ok(!(m[1] in fields),'duplicate '+m[1]+' in '+path);fields[m[1]]=m[2];}
  assert.equal(fields['og:type'],'website');assert.equal(fields['og:site_name'],'KINDELORA');
  assert.equal(fields['og:image'],image);assert.equal(fields['og:image:secure_url'],image);assert.equal(fields['og:image:type'],'image/png');
  assert.equal(fields['og:image:width'],String(imageWidth));assert.equal(fields['og:image:height'],String(imageHeight));
  assert.ok(read(path).includes('width="'+imageWidth+'" height="'+imageHeight+'"'),'intrinsic dimensions must match PNG: '+path);
  assert.ok(fields['og:image:alt']);assert.equal(fields['twitter:card'],'summary_large_image');assert.equal(fields['twitter:image'],image);
  assert.equal(fields['twitter:title'],fields['og:title']);assert.equal(fields['twitter:description'],fields['og:description']);assert.equal(fields['twitter:image:alt'],fields['og:image:alt']);
  assert.match(fields['og:description'],/complimentary/);assert.match(fields['og:description'],/No account or payment needed/);
  assert.doesNotMatch(Object.values(fields).join(' '),/free trial|7.day|guaranteed|cure/i);
  assert.equal(fields['og:url'],undefined,'do not replace channel identity with a shared social URL');
 }
});


test('SEREN sample provides accessible text even without JavaScript',()=>{
 const h=read('seren-sample.html');
 assert.match(h,/class="skip" href="#main"/);
 assert.match(h,/<main id="main">/);
 assert.match(h,/id="sample-status" role="status">Enjoy the quiet text reflection below\./);
 assert.match(h,/<audio[^>]*hidden/);
 assert.match(h,/href="\/wellbeing-start\.html#membership"/);
});

function sampleHarness(){
 const vm=require('node:vm');let resolve,reject,timeout,error,options,cleared=false;
 const listeners={};const buttons=[];const controls={hidden:true,appendChild(){}};const button={hidden:true,insertAdjacentElement(position,element){assert.equal(element,controls);},addEventListener(n,fn){listeners[n]=fn;}};const status={textContent:'',insertAdjacentElement(position,element){assert.equal(position,'afterend');assert.equal(element,button);}},player={hidden:true,duration:60,currentTime:0,playbackRate:1,loads:0,load(){assert.equal(this.src,undefined);this.loads++;},pause(){},addEventListener(n,fn){assert.ok(['error','playing','ended'].includes(n));listeners[n]=fn;if(n==='error')error=fn;},removeAttribute(n){assert.equal(n,'src');delete this.src;}};
 vm.runInNewContext(read('assets/js/seren-public-sample.js'),{
  document:{getElementById(id){return id==='sample-player'?player:status;},createElement(tag){if(tag==='div')return controls;if(!buttons.length){buttons.push(button);return button;}const b={addEventListener(n,fn){this.click=fn;}};buttons.push(b);return b;}},
  AbortController,
  setTimeout(fn,ms){assert.equal(ms,8000);timeout=fn;return 1;},
  clearTimeout(id){assert.equal(id,1);cleared=true;},
  fetch(url,opt){assert.equal(url,'/api/public/seren-sample');options=opt;return new Promise((ok,fail)=>{resolve=ok;reject=fail;});}
 });
 return {status,player,button,buttons,controls,listeners,get options(){return options;},resolve:(v)=>resolve(v),reject:(v)=>reject(v),timeout:()=>timeout(),error,cleared:()=>cleared};
}
const settleSample=()=>new Promise(resolve=>setImmediate(resolve));
const sampleResponse=(ok=true,type='audio/mpeg')=>({ok,headers:{get:()=>type}});
test('SEREN availability is anonymous, bounded and ignores a late successful response',async()=>{
 const h=sampleHarness();
 assert.equal(h.options.method,'HEAD');assert.equal(h.options.credentials,'omit');assert.equal(h.options.cache,'no-store');
 assert.match(h.status.textContent,/Checking/);assert.equal(h.player.hidden,true);
 h.timeout();assert.equal(h.options.signal.aborted,true);assert.match(h.status.textContent,/quiet text reflection/);
 h.resolve(sampleResponse());await settleSample();assert.equal(h.player.hidden,true);assert.equal(h.player.src,undefined);
});
test('SEREN valid response enables only the public sample; playback errors restore text fallback',async()=>{
 const h=sampleHarness();h.resolve(sampleResponse());await settleSample();
 assert.equal(h.cleared(),true);assert.equal(h.player.hidden,false);assert.equal(h.player.src,'/api/public/seren-sample');
 h.timeout();assert.equal(h.player.hidden,false);
 h.error();assert.equal(h.player.loads,1);assert.equal(h.player.hidden,true);assert.equal(h.player.src,undefined);assert.match(h.status.textContent,/quiet text reflection/);
});
test('SEREN bad status, invalid content type and network rejection stay fail-closed',async()=>{
 for(const mode of ['status','type','network']){
  const h=sampleHarness();
  if(mode==='network')h.reject(Error('offline'));else h.resolve(sampleResponse(mode!=='status',mode==='type'?'text/html':'audio/mpeg'));
  await settleSample();assert.equal(h.cleared(),true);assert.equal(h.player.hidden,true);assert.equal(h.player.src,undefined);assert.match(h.status.textContent,/quiet text reflection/);
 }
});

test('SEREN retry recovers after failure and announces playback and completion',async()=>{
 const h=sampleHarness();h.reject(Error('offline'));await settleSample();assert.equal(h.button.hidden,false);assert.equal(h.button.disabled,false);
 const retry=h.listeners.click();assert.equal(h.button.disabled,true);h.resolve(sampleResponse());await retry;assert.equal(h.player.hidden,false);assert.equal(h.button.hidden,true);
 h.listeners.playing();assert.match(h.status.textContent,/Playing/);h.listeners.ended();assert.match(h.status.textContent,/complete/);
});

test('SEREN controls are gated by availability and bound seeking and speed',async()=>{
 const h=sampleHarness();assert.equal(h.controls.hidden,true);
 h.buttons[2].click();assert.equal(h.player.currentTime,0);
 h.resolve(sampleResponse());await settleSample();assert.equal(h.controls.hidden,false);
 h.buttons[2].click();assert.equal(h.player.currentTime,15);
 h.player.currentTime=59;h.buttons[2].click();assert.equal(h.player.currentTime,60);
 h.player.currentTime=2;h.buttons[1].click();assert.equal(h.player.currentTime,0);
 h.buttons[3].click();assert.equal(h.player.playbackRate,1.25);
 h.player.duration=NaN;h.buttons[2].click();assert.equal(h.player.currentTime,0);
 h.error();assert.equal(h.controls.hidden,true);
 h.buttons[3].click();assert.equal(h.player.playbackRate,1.25);
});
