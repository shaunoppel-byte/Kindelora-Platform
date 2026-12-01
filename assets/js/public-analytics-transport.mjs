import {measurementId,publicAnalyticsConfig} from './public-analytics-policy.mjs';
export function createGoogleTransport({win,doc,allowed}){
 let generation=0,script=null;
 const disableKey='ga-disable-'+measurementId;
 function stop(){generation++;win[disableKey]=true;if(script){script.remove();script=null;}}
 function send(id){
 if(id!==measurementId||!allowed()||win.location.search||win.location.hash)return;
 const config=publicAnalyticsConfig({origin:win.location.origin,pathname:win.location.pathname,consent:'granted'});
 if(!config)return;
 stop();const current=generation;
 win[disableKey]=false;
 win.dataLayer=win.dataLayer||[];
 function tag(){win.dataLayer.push(arguments);}
 script=doc.createElement('script');script.async=true;script.referrerPolicy='no-referrer';
 script.src='https://www.googletagmanager.com/gtag/js?id='+measurementId;
 script.onload=()=>{if(current!==generation)return;if(!allowed()||win.location.search||win.location.hash||!publicAnalyticsConfig({origin:win.location.origin,pathname:win.location.pathname,consent:'granted'})){stop();return;}tag('js',new Date());tag('config',measurementId,config);tag('event','page_view',config);};
 script.onerror=()=>{if(current===generation)stop();};
 doc.head.append(script);
 }
 return {send,stop};
}
