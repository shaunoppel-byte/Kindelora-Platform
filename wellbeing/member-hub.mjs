import {buildJourney} from './guided-journeys.mjs';
import {findMoments} from './moment-discovery.mjs';
import {localMoment,chooseMoment} from '../assets/js/signature-moment.mjs';
import {validSessionId,MAX_SESSIONS,categories,categoryOf} from './catalogue-policy.mjs';
import {verifiedLibraryKey,readLibrary,changeLibrary,journeySummary} from './personal-library.mjs';
const $=id=>document.getElementById(id);
const status=$('availability'),sessions=$('sessions'),tools=$('library-tools'),feature=$('daily-feature'),search=$('wb-search'),filter=$('wb-filter'),count=$('session-count');
// Mixed-version HTML may temporarily lack the additive filters; retain safe original discovery.
const purpose=$('wb-purpose'),minutes=$('wb-minutes');
function clearIntent(){if(purpose)purpose.value='';if(minutes)minutes.value='';}
const quickNav=$('wb-experience-nav'),quickSleep=$('wb-quick-sleep'),quickJourney=$('wb-quick-journey'),quickLibrary=$('wb-quick-library'),journeyDisclosure=$('journey-disclosure');
const journeyPanel=$('guided-journeys'),journeyTheme=$('journey-theme'),journeyDays=$('journey-days'),journeyMinutes=$('journey-minutes'),journeyCount=$('journey-summary'),journeyPlan=$('journey-plan');
function clearJourneyPlan(){if(journeyDisclosure)journeyDisclosure.open=false;if(journeyPanel)journeyPanel.hidden=true;if(journeyPlan)journeyPlan.replaceChildren();if(journeyCount)journeyCount.textContent='';if(journeyTheme)journeyTheme.value='calm';if(journeyDays)journeyDays.value='7';if(journeyMinutes)journeyMinutes.value='0';}
function drawJourney(){
 if(!journeyPanel||!journeyTheme||!journeyDays||!journeyMinutes||!journeyCount||!journeyPlan||document.hidden||!catalogue.length||tools.hidden)return;
 const plan=buildJourney(catalogue,{theme:journeyTheme.value,days:Number(journeyDays.value),minutes:Number(journeyMinutes.value)});
 journeyPlan.replaceChildren();journeyPanel.hidden=false;
 if(!plan.length){journeyCount.textContent='No released sessions fit these choices. Try another intention or duration.';return;}
 const unique=new Set(plan.map(x=>x.session.id)).size;
 journeyCount.textContent=plan.length+' suggested days · '+unique+' different released recordings. '+(unique<plan.length?'Some recordings repeat so you can revisit familiar moments. ':'')+'Listen whenever you choose.';
 for(const entry of plan){const li=document.createElement('li'),day=document.createElement('small'),link=document.createElement('a');day.textContent='Day '+entry.day+(entry.repeat?' · Revisit':'');link.href=playerHref(entry.session.id);link.textContent=entry.session.title+' · '+Math.ceil(entry.session.duration/60)+' min';li.append(day,link);journeyPlan.append(li);}
}
for(const control of [journeyTheme,journeyDays,journeyMinutes])control?.addEventListener('change',drawJourney);
const sleepPanel=$('sleep-sanctuary'),sleepCollection=$('sleep-collection'),sleepDuration=$('sleep-duration'),sleepCount=$('sleep-count'),sleepResults=$('sleep-results');
function clearSleep(){if(sleepPanel)sleepPanel.hidden=true;if(sleepCollection)sleepCollection.open=false;if(sleepDuration)sleepDuration.value='';if(sleepCount)sleepCount.textContent='';if(sleepResults)sleepResults.replaceChildren();}
function drawSleep(){
 if(!sleepPanel||!sleepCollection||!sleepDuration||!sleepCount||!sleepResults||document.hidden||tools.hidden||!catalogue.length)return;
 const available=findMoments(catalogue,{purpose:'rest'}),matches=findMoments(catalogue,{purpose:'rest',minutes:sleepDuration.value});
 sleepPanel.hidden=!available.length;if(quickSleep)quickSleep.hidden=!available.length;sleepResults.replaceChildren();
 if(!available.length){sleepCount.textContent='';return;}
 sleepCount.textContent=matches.length+' of '+available.length+' released evening recordings';
 if(!matches.length){const p=document.createElement('p');p.textContent='No recordings fit that duration. Choose another time or any duration.';sleepResults.append(p);return;}
 for(const [cat,label] of [['sleep','Sleep'],['soundscapes','Soundscapes']]){
  const group=matches.filter(s=>categoryOf(s.id)===cat).sort((a,b)=>a.duration-b.duration||a.title.localeCompare(b.title));
  if(!group.length)continue;
  const heading=document.createElement('h3');heading.textContent=label;sleepResults.append(heading);
  for(const s of group){const a=document.createElement('a');a.href=playerHref(s.id);a.textContent=s.title+' · '+Math.ceil(s.duration/60)+' min';sleepResults.append(a);}
 }
}
sleepDuration?.addEventListener('change',drawSleep);
quickSleep?.addEventListener('click',()=>{if(sleepCollection&&!sleepPanel?.hidden)sleepCollection.open=true;});
quickJourney?.addEventListener('click',()=>{if(journeyDisclosure&&!journeyPanel?.hidden)journeyDisclosure.open=true;});
const jumps=[...document.querySelectorAll('[data-wb-jump]')];
const accessAction=$('wb-access-action'),accessLink=$('wb-access-link'),retryAction=$('wb-retry-action');
$('wb-retry')?.addEventListener('click',()=>check());
function showRetry(visible){if(retryAction)retryAction.hidden=!visible;}
function showAccessAction(kind){
 if(!accessAction||!accessLink)return;
 accessAction.hidden=!kind;
 if(kind==='signin'){accessLink.href='/plus-account.html#login';accessLink.textContent='Sign in to your account →';}
 else if(kind==='plus'){accessLink.href='/#plus-checkout-panel';accessLink.textContent='Explore PLUS membership →';}
 else{accessLink.href='/plus-account.html#login';accessLink.textContent='Sign in';}
}
let generation=0,controller,initialCategoryNavigation=true,catalogue=[];
const personal=$('personal-library'),personalItems=$('personal-items'),enable=$('personal-enable'),clearSaved=$('personal-clear'),personalStatus=$('personal-status');
let libraryKey=null,library=null,busy=false;
function resetPersonal(){if(quickLibrary)quickLibrary.hidden=true;libraryKey=null;library=null;busy=false;if(personal){personal.hidden=true;personalItems.replaceChildren();personalStatus.textContent='';}}
function renderPersonal(){
 if(!personal||!library||document.hidden)return;
 personal.hidden=false;if(quickLibrary)quickLibrary.hidden=false;enable.hidden=library.enabled;clearSaved.hidden=!library.enabled;
 personalItems.replaceChildren();
 if(!library.enabled){personalStatus.textContent='Optional device-only storage is off.';return;}
 personalStatus.textContent='Saved on this device only. Clear whenever you choose.';
 const heading=document.createElement('h3');heading.textContent='My favourites';personalItems.append(heading);
 const saved=catalogue.filter(s=>library.favourites.includes(s.id));
 if(!saved.length){const p=document.createElement('p');p.textContent='Save a session from your library below.';personalItems.append(p);}
 for(const s of saved){const a=document.createElement('a');a.href=playerHref(s.id);a.textContent=s.title;personalItems.append(a);}
 const resume=catalogue.find(s=>s.id===library.resume?.id&&library.resume.seconds<s.duration);
 if(resume){const a=document.createElement('a');a.href=playerHref(resume.id)+'&resume=1';a.textContent='Continue listening: '+resume.title;personalItems.append(a);}
 const journey=document.createElement('section');journey.className='wb-journey';const journeyHeading=document.createElement('h3');journeyHeading.textContent='Your moments of kindness';journey.append(journeyHeading);
 const summary=journeySummary(library.journey);const metrics=document.createElement('div');metrics.className='wb-journey-metrics';
 for(const [label,value] of [['Saved moments',summary.moments],['Minutes saved',Math.floor(summary.seconds/60)],['Days with saved moments',summary.days]]){const card=document.createElement('div'),number=document.createElement('strong'),caption=document.createElement('span');number.textContent=String(value);caption.textContent=label;card.append(number,caption);metrics.append(card);}journey.append(metrics);
 const note=document.createElement('p');note.textContent='At your own pace. These reflect only listening moments you choose to save on this device, not health outcomes.';journey.append(note);
 if(summary.moments){const recent=document.createElement('h4');recent.textContent='Recently saved moments';journey.append(recent);for(const entry of library.journey.slice(0,5)){const session=catalogue.find(s=>s.id===entry.id);if(!session)continue;const a=document.createElement('a');a.href=playerHref(session.id);a.textContent=session.title+' · '+entry.day;journey.append(a);}const erase=document.createElement('button');erase.type='button';erase.textContent='Clear journey history';erase.addEventListener('click',()=>mutate({type:'clearJourney'}));journey.append(erase);}
 personalItems.append(journey);
}
async function loadPersonal(current){
 if(!personal)return;
 try{const key=await verifiedLibraryKey({signal:controller.signal});
  if(current!==generation||document.hidden)return;
  library=readLibrary(localStorage,key);libraryKey=key;renderPersonal();draw();
 }catch{if(current===generation)resetPersonal();}
}
async function mutate(action){
 if(!libraryKey||busy||document.hidden)return;
 const current=generation,key=libraryKey;busy=true;
 try{
  const fresh=await verifiedLibraryKey({signal:controller.signal});
  if(current!==generation||document.hidden)return;
  if(fresh!==key){clear();status.textContent='Your account has changed. Reopen your library.';return;}
  library=changeLibrary(localStorage,key,action);renderPersonal();draw();
 }catch{if(current===generation)personalStatus.textContent='Unable to save. Please try again.';}
 finally{if(current===generation)busy=false;}
}
enable?.addEventListener('click',()=>mutate({type:'enable'}));
clearSaved?.addEventListener('click',()=>mutate({type:'clear'}));
const ownCategory=value=>Object.hasOwn(categories,value);
const playerHref=id=>'./private-player.html?session='+encodeURIComponent(id);
let trialExpiryTimer=null;
function clear(){if(quickNav)quickNav.hidden=true;if(quickSleep)quickSleep.hidden=true;showAccessAction(null);resetPersonal();clearJourneyPlan();clearSleep();if(trialExpiryTimer!==null){clearTimeout(trialExpiryTimer);trialExpiryTimer=null;}showRetry(false);controller?.abort();generation++;catalogue=[];sessions.hidden=true;sessions.replaceChildren();feature.hidden=true;feature.replaceChildren();tools.hidden=true;search.value='';filter.value='';clearIntent();count.textContent='';for(const jump of jumps)jump.hidden=true;status.textContent='Checking availability…';}
function draw(){
 if(tools.hidden||document.hidden)return;
 const q=search.value.trim().toLocaleLowerCase().slice(0,100);
 const selected=ownCategory(filter.value)?filter.value:'';
 const matches=findMoments(catalogue,{query:q,category:selected,purpose:purpose?.value||'',minutes:minutes?.value||''});
 sessions.replaceChildren();
 count.textContent=matches.length+' of '+catalogue.length+' released sessions';
 if(!matches.length){const p=document.createElement('p');p.textContent='No sessions match these filters. Try a different search or clear the filters.';sessions.append(p);return;}
 for(const [category,label] of Object.entries(categories)){
  if(selected&&category!==selected)continue;
  const items=matches.filter(s=>categoryOf(s.id)===category);
  if(!items.length&&(q||purpose?.value||minutes?.value))continue;
  const heading=document.createElement('h2');heading.textContent=label;heading.id='wb-category-'+category;sessions.append(heading);
  if(!items.length){const p=document.createElement('p');p.textContent='No released sessions in this experience yet.';sessions.append(p);continue;}
  const list=document.createElement('ul');
  for(const s of items){const li=document.createElement('li'),a=document.createElement('a');a.href=playerHref(s.id);a.textContent=s.title+' · '+Math.ceil(s.duration/60)+' min';li.append(a);if(library?.enabled){const button=document.createElement('button');button.type='button';const selected=library.favourites.includes(s.id);button.textContent=selected?'Remove favourite':'Save favourite';button.setAttribute('aria-pressed',String(selected));button.setAttribute('aria-label',(selected?'Remove favourite: ':'Save favourite: ')+s.title);button.addEventListener('click',()=>mutate({type:'toggle',id:s.id}));li.append(button);}list.append(li);}
  sessions.append(list);
 }
}
function showFeature(){
 const now=new Date();
 const day=Math.floor(Date.UTC(now.getFullYear(),now.getMonth(),now.getDate())/86400000);
 const moment=localMoment(now.getHours());
 const s=chooseMoment(catalogue,now.getHours(),day,categoryOf);if(!s)return;
 const label=document.createElement('p');label.className='eyebrow';label.textContent='YOUR MOMENT FOR TODAY';
 const heading=document.createElement('h2');heading.textContent=s.title;
 const desc=document.createElement('p');desc.textContent=categories[categoryOf(s.id)]+' · '+Math.ceil(s.duration/60)+' min · Featured from the released library';
 const link=document.createElement('a');link.href=playerHref(s.id);link.textContent='Begin your moment →';
 const explanation=document.createElement('p');explanation.textContent=categoryOf(s.id)===moment.category?moment.copy+' Suggested for this time of day.':'A suggestion from your available library. Choose any experience that suits you.';
 feature.replaceChildren(label,heading,desc,explanation,link);feature.hidden=false;
}
search.addEventListener('input',draw);filter.addEventListener('change',draw);purpose?.addEventListener('change',draw);minutes?.addEventListener('change',draw);
$('wb-clear').addEventListener('click',()=>{search.value='';filter.value='';clearIntent();draw();search.focus();});
for(const jump of jumps){jump.addEventListener('click',()=>{if(tools.hidden)return;const category=jump.dataset.wbJump;if(!ownCategory(category))return;search.value='';filter.value=category;clearIntent();draw();});}
async function check(){
 clear();const current=generation;controller=new AbortController();
 const signal=controller.signal;
 if(document.hidden)return;
 const stale=()=>current!==generation||document.hidden;
 try{
  const response=await fetch('/api/wellbeing/access',{credentials:'same-origin',cache:'no-store',redirect:'error',signal});
  if(stale())return;
  if(response.status===401){status.textContent='Please sign in to check your membership access.';showAccessAction('signin');return;}
  if(response.status===403){status.textContent='Wellbeing sessions require an active PLUS membership.';showAccessAction('plus');return;}
  if(!response.ok)throw new Error('unavailable');
  const gate=await response.json();
  if(stale())return;
  if(gate.available!==true||gate.entitled!==true)throw new Error('unavailable');
  if(gate.reason==='complimentary_trial'){if(!Number.isSafeInteger(gate.expiresAtMs)||gate.expiresAtMs<=Date.now())throw new Error('unavailable');trialExpiryTimer=setTimeout(()=>{clear();status.textContent='Your complimentary pass has ended.';showAccessAction('plus');},gate.expiresAtMs-Date.now());}
  const batches=await Promise.all(Object.keys(categories).map(async category=>{
   const response=await fetch('/api/wellbeing/catalogue?category='+encodeURIComponent(category),{credentials:'same-origin',cache:'no-store',redirect:'error',signal});
   if(!response.ok)throw new Error('unavailable');const data=await response.json();
   if(data.ok!==true||!Array.isArray(data.sessions)||data.sessions.some(s=>categoryOf(s?.id)!==category))throw new Error('unavailable');return data.sessions;
  }));
  const data={ok:true,sessions:batches.flat()};
  if(stale())return;
  if(data.ok!==true||!Array.isArray(data.sessions)||data.sessions.length>MAX_SESSIONS)throw new Error('unavailable');
  const seen=new Set(),validated=[];
  for(const s of data.sessions){
   if(seen.has(s.id)||typeof s.id!=='string'||!validSessionId(s.id)||typeof s.title!=='string'||!s.title.trim()||s.title.length>500||!Number.isInteger(s.duration)||s.duration<=0)throw new Error('unavailable');
   seen.add(s.id);validated.push({id:s.id,title:s.title,duration:s.duration});
  }
  if(!validated.length){status.textContent='No wellbeing sessions are currently available.';showRetry(true);return;}
  catalogue=validated;
  tools.hidden=false;sessions.hidden=false;if(quickNav)quickNav.hidden=false;for(const jump of jumps)jump.hidden=false;
  const target=initialCategoryNavigation?Object.keys(categories).find(category=>location.hash==='#wb-category-'+category):null;
  if(target)filter.value=target;
  draw();showFeature();drawJourney();drawSleep();status.textContent='Choose a moment for yourself.';void loadPersonal(current);
  if(initialCategoryNavigation){initialCategoryNavigation=false;if(location.hash==='#sleep-sanctuary'&&sleepPanel&&!sleepPanel.hidden){sleepCollection.open=true;sleepPanel.scrollIntoView({block:'start'});}else if(location.hash==='#guided-journeys'&&journeyDisclosure&&journeyPanel&&!journeyPanel.hidden){journeyDisclosure.open=true;journeyPanel.scrollIntoView({block:'start'});}else if(target)document.getElementById('wb-category-'+target)?.scrollIntoView({block:'start'});}
 }catch{if(!stale()){clear();status.textContent='Wellbeing sessions are not currently available. Please check your connection and try again.';showRetry(true);}}
}
check();
window.addEventListener('pagehide',clear);
window.addEventListener('offline',clear);window.addEventListener('online',check);
window.addEventListener('pageshow',e=>{if(e.persisted)check();});
document.addEventListener('visibilitychange',()=>document.hidden?clear():check());
