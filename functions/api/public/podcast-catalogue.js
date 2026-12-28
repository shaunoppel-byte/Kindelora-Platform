import {publicPodcastCatalogue} from '../../../wellbeing/podcast-public-catalogue.mjs';
export function catalogueResponse(request){
 if(request.method!=='GET'&&request.method!=='HEAD')return new Response(null,{status:405,headers:{allow:'GET, HEAD'}});
 if(new URL(request.url).search)return new Response(null,{status:400});
 return new Response(request.method==='HEAD'?null:JSON.stringify({episodes:publicPodcastCatalogue()}),{headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','cross-origin-resource-policy':'same-origin'}});
}
export const onRequest=({request})=>catalogueResponse(request);
