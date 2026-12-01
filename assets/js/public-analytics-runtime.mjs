import {publicAnalyticsConfig,measurementId} from './public-analytics-policy.mjs';
export function createAnalyticsGate({location,readConsent,send,stop,enabled=false}){
 let started=false;
 function revoke(){if(started){started=false;stop();}}
 return {refresh(){
 const config=enabled&&publicAnalyticsConfig({origin:location.origin,pathname:location.pathname,consent:readConsent()});
 if(!config||location.search||location.hash){revoke();return false;}
 if(!started){started=true;try{send(measurementId,config);}catch{revoke();return false;}}
 return true;
 },revoke};
}
