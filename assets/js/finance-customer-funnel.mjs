// Owner data fetched only via the existing authenticated API boundary.
// Business/filter/visibility changes clear data synchronously; no cross-brand fallback.
export function parseFunnel(d){
 const ks=['registered','verified','prepared','paid','matured','matured_verified','matured_prepared','matured_paid'];
 const c=d?.counts,valid=n=>Number.isSafeInteger(n)&&n>=0;
 const time=s=>typeof s==='string'&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s;
 if(d?.ok!==true||d.brand!=='KIN'||d.source!=='verified_registration_receipt_cohort'||d.manual_customer_classification_required!==true||d.cohort_days!==30||d.observation_days!==14||!time(d.asOf)||!time(d.from)||Date.parse(d.asOf)-Date.parse(d.from)!==30*86400000||!c||!ks.every(k=>valid(c[k]))||c.registered>10000||c.verified>c.registered||c.prepared>c.verified||c.paid>c.prepared||c.matured>c.registered||c.matured_verified>Math.min(c.matured,c.verified)||c.matured_prepared>Math.min(c.matured_verified,c.prepared)||c.matured_paid>Math.min(c.matured_prepared,c.paid))throw Error('Invalid evidence');
 for(const [a,b] of [['verified','matured_verified'],['prepared','matured_prepared'],['paid','matured_paid']])if(c[a]-c[b]>c.registered-c.matured)throw Error('Invalid maturity');
 const rates=Object.fromEntries(['verified','prepared','paid'].map(k=>[k,c.matured===0?null:Math.round(c['matured_'+k]/c.matured*10000)/100]));
 if(!Object.keys(rates).every(k=>d.rates?.[k]===rates[k]))throw Error('Invalid rates');
 return {counts:Object.fromEntries(ks.map(k=>[k,c[k]])),rates,from:d.from,asOf:d.asOf};
}
// Independent acquisition and trial sources; never cross-divide unlike populations.
export function parseAcquisition(d,kind){
 const int=n=>Number.isSafeInteger(n)&&n>=0, time=s=>typeof s==='string'&&Number.isFinite(Date.parse(s));
 if(d?.ok!==true||d.brand!=='KIN'||d.period!=='month'||!time(d.asOf)||!time(d.from)||Date.parse(d.from)>Date.parse(d.asOf))throw Error('Invalid traffic evidence');
 if(kind==='rum'&&d.source==='cloudflare_web_analytics'&&int(d.visits)&&int(d.pageviews)&&(d.visits>0||d.pageviews>0))return {visits:d.visits,pageviews:d.pageviews};
 if(kind==='marketing'&&d.source==='cloudflare_analytics_engine'&&d.scope==='public-introduction-consented-only'&&d.observedRecordsOnly===true&&d.visits===null&&int(d.estimatedPageviews)&&d.estimatedPageviews>0&&time(d.observedFrom)&&Date.parse(d.observedFrom)>=Date.parse(d.from)&&Date.parse(d.observedFrom)<Date.parse(d.asOf))return {estimatedPageviews:d.estimatedPageviews,observedFrom:d.observedFrom,asOf:d.asOf,partialCoverage:d.partialCoverage===true};
 throw Error('Invalid traffic evidence');
}
export function parseTrials(d){
 const c=d?.total,int=n=>Number.isSafeInteger(n)&&n>=0;
 if(d?.ok!==true||d.brand!=='KIN'||d.source!=='verified_trial_ledger'||d.observation_days!==7||!Number.isFinite(Date.parse(d.asOf))||!c||!['opted_in','started','matured','matured_converted'].every(k=>int(c[k]))||c.started>c.opted_in||c.matured>c.started||c.matured_converted>c.matured)throw Error('Invalid trial evidence');
 const rate=c.matured===0?null:Math.round(c.matured_converted/c.matured*10000)/100;
 if(c.conversion_percent!==rate)throw Error('Invalid trial rate');
 return {started:c.started,matured:c.matured,converted:c.matured_converted,rate};
}
if(typeof document!=='undefined'){
 const panel=document.querySelector('[aria-label="KINDELORA customer performance"]'),scope=document.getElementById('business');
 if(panel&&scope){
 const el=(t,cl,txt='')=>{const n=document.createElement(t);n.className=cl;n.textContent=txt;return n;};
 const section=el('section',''),grid=el('div','stats',''),status=el('p','muted','Source unavailable'),refresh=el('button','action','Refresh registration cohort');
 section.setAttribute('aria-label','KINDELORA registration conversion cohort');status.setAttribute('role','status');refresh.type='button';
 section.append(el('h2','','KINDELORA · Customer conversion funnel'),el('p','muted','Retained registrations in the last 30 days; each account is observed for up to 14 days. Excludes owner and known QA IDs; other test accounts require owner classification. Rates use only matured accounts.'),grid,status,refresh);
 const sources=el('div','stats',''),sourceStatus=el('p','muted','Acquisition and trial sources not yet refreshed.');sourceStatus.setAttribute('role','status');section.insertBefore(el('h3','','Acquisition and trial evidence · separate populations'),grid);section.insertBefore(sources,grid);section.insertBefore(sourceStatus,grid);
 const independent={};for(const [k,label,note] of [['visits','Website visits','Web Analytics · month to date · not unique people'],['intro','Consented introduction page views','Separate Analytics Engine estimate · month to date'],['started','Verified trials started','All observed trial ledger records'],['trialRate','Matured trial-to-paid conversion','Verified matured trial cohort; seven-day post-charge observation']]){const card=el('div','card'),metric=el('div','metric','—');independent[k]=metric;card.append(el('h3','',label),metric,el('p','muted',note));sources.append(card);}
 const values={};for(const [k,label,note] of [['registered','Registered accounts','Same retained cohort'],['verified','Email verified','Within 14 days'],['prepared','Prepared subscription orders','Distinct accounts; not PayFast handovers'],['paid','Verified paid subscription orders','Distinct accounts; current paid order status and linked receipt'],['matured','Matured registrations','Full 14-day observation'],['verifiedRate','Email verification rate','Matured cohort'],['preparedRate','Order preparation rate','Matured cohort'],['paidRate','Registration-to-paid conversion','Matured cohort']]){
 const card=el('div','card'),metric=el('div','metric','—');values[k]=metric;card.append(el('h3','',label),metric,el('p','muted',note));grid.append(card);
 }
 section.append(el('p','muted','Visitor acquisition, trial-cohort conversion and active membership remain separate verified sources. Page views and server requests are never used as registration denominators. Paid evidence is not bank settlement or proof of current entitlement.'));
 panel.after(section);let generation=0,controller;
 const visible=()=>!document.hidden&&['all','KIN'].includes(scope.value)&&!panel.hidden;
 const clear=()=>{generation++;controller?.abort();for(const e of [...Object.values(values),...Object.values(independent)])e.textContent='—';sourceStatus.textContent='Acquisition and trial sources not yet refreshed.';status.textContent='Refresh to check verified owner source';refresh.disabled=false;};
 async function load(){clear();section.hidden=panel.hidden;if(!visible())return;const ticket=generation;controller=new AbortController();refresh.disabled=true;status.textContent='Checking verified cohort…';sourceStatus.textContent='Checking independent sources…';
 const fetchJson=async path=>{const r=await fetch(path,{credentials:'same-origin',cache:'no-store',signal:controller.signal});if(!r.ok)throw Error(r.status===401?'sign-in':r.status===403?'not-owner':r.status===503?'source':'unavailable');return r.json();};
 const ok=()=>ticket===generation&&visible();
 const work=[
 fetchJson('/api/member/executive-registration-funnel').then(parseFunnel).then(d=>{if(!ok())return;for(const k of ['registered','verified','prepared','paid','matured'])values[k].textContent=d.counts[k].toLocaleString('en-ZA');for(const k of ['verified','prepared','paid'])values[k+'Rate'].textContent=d.rates[k]===null?'—':d.rates[k].toFixed(2)+'%';status.textContent=d.from.slice(0,10)+' to '+d.asOf.slice(0,10)+' (UTC) · '+(d.counts.registered-d.counts.matured)+' still observing · Refreshed '+d.asOf;}).catch(error=>{if(ok())status.textContent=error.message==='sign-in'?'Sign in with the verified owner account to check the registration cohort.':error.message==='not-owner'?'This account is not authorised to view the registration cohort.':error.message==='source'?'Verified registration cohort unavailable — source not yet available. Not a measured zero.':'Registration cohort unavailable — response could not be verified.';}),
 fetchJson('/api/member/executive-traffic?brand=KIN&period=month').then(d=>parseAcquisition(d,'rum')).then(d=>{if(ok())independent.visits.textContent=d.visits.toLocaleString('en-ZA');}).catch(()=>{}),
 fetchJson('/api/member/executive-traffic?brand=KIN&period=month&source=marketing').then(d=>parseAcquisition(d,'marketing')).then(d=>{if(ok()){independent.intro.textContent=d.estimatedPageviews.toLocaleString('en-ZA');sourceStatus.textContent='Introduction observations from '+d.observedFrom+' · '+(d.partialCoverage?'partial interval':'observed records only');}}).catch(()=>{}),
 fetchJson('/api/member/executive-trials?brand=KIN').then(parseTrials).then(d=>{if(ok()){independent.started.textContent=d.started.toLocaleString('en-ZA');independent.trialRate.textContent=d.rate===null?'—':d.rate.toFixed(2)+'%';}}).catch(()=>{})
 ];
 await Promise.allSettled(work);if(ok()){if(sourceStatus.textContent==='Checking independent sources…')sourceStatus.textContent='Only verified source values are shown. A dash means unavailable or no mature denominator.';refresh.disabled=false;}
 }
 const reset=()=>{clear();section.hidden=panel.hidden||!['all','KIN'].includes(scope.value);};
 const refreshWhenVisible=()=>{reset();if(visible())load();};
 scope.addEventListener('change',refreshWhenVisible);document.addEventListener('visibilitychange',refreshWhenVisible);window.addEventListener('pagehide',clear);window.addEventListener('pageshow',e=>{if(e.persisted)refreshWhenVisible();});refresh.addEventListener('click',load);refreshWhenVisible();
 }
}
