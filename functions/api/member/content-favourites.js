import {reply,ready,member,originOK} from './_auth.js';
import {CONTENT_IDS,validFavourite} from '../../../wellbeing/public-favourites-policy.mjs';
export async function onRequest({request,env}){
 if(!['GET','POST'].includes(request.method))return reply({ok:false},405,{allow:'GET, POST'});
 if(env.MEMBER_FAVOURITES_ENABLED!=='true'||!ready(env))return reply({ok:false,reason:'unavailable'},503);
 if(request.method==='POST'&&!originOK(request))return reply({ok:false},403);
 if(new URL(request.url).search)return reply({ok:false},400);
 try{const user=await member(request,env);if(!user)return reply({ok:false},401);
 if(request.method==='GET'){const rows=await env.DB.prepare('SELECT content_id FROM member_content_favourites WHERE member_id=? LIMIT 20').bind(user.id).all();return reply({ok:true,ids:rows.results.map(x=>x.content_id).filter(x=>CONTENT_IDS.includes(x))});}
 if(request.headers.get('content-type')?.split(';')[0]!=='application/json')return reply({ok:false},415);
 const reader=request.body?.getReader();if(!reader)return reply({ok:false},400);let size=0;const chunks=[];while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>1024){await reader.cancel();return reply({ok:false},413);}chunks.push(value);}const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}let body;try{body=JSON.parse(new TextDecoder().decode(bytes));}catch{return reply({ok:false},400);}if(!validFavourite(body))return reply({ok:false},400);
 if(body.saved)await env.DB.prepare('INSERT OR IGNORE INTO member_content_favourites(member_id,content_id) VALUES(?,?)').bind(user.id,body.id).run();else await env.DB.prepare('DELETE FROM member_content_favourites WHERE member_id=? AND content_id=?').bind(user.id,body.id).run();return reply({ok:true,id:body.id,saved:body.saved});
 }catch{return reply({ok:false,reason:'unavailable'},503);}
}
