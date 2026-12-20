// A bodyless POST lets the browser send Origin on private reads. Both
// handlers enforce the existing exact origin, membership and ownership checks.
import {onRequestGet as vault} from './vault.js';
import {onRequestGet as entries} from './entries.js';
import {reply} from '../member/_auth.js';

export async function onRequestPost(context){
 const {request}=context;
 const target=request.headers.get('x-reflect-read');
 if(request.body!==null||new URL(request.url).search||!['vault','entries'].includes(target)){
  return reply({error:'invalid_read'},400,{'cache-control':'private, no-store'});
 }
 return target==='vault'?vault(context):entries(context);
}
