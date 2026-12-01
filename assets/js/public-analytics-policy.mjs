export const measurementId='G-V5HCMT90PY';
export function publicAnalyticsConfig({origin,pathname,consent}={}){
 if(origin!=='https://kindelora.pages.dev'||!['/','/index.html'].includes(pathname)||consent!=='granted')return null;
 return {send_page_view:false,allow_google_signals:false,allow_ad_personalization_signals:false,page_location:'https://kindelora.pages.dev/',page_referrer:'',page_title:'Home'};
}
