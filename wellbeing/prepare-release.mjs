import {acceptanceComplete} from './recording-acceptance.mjs';
import {validRecordedSession} from './recorded-session.mjs';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {validSessionId,MAX_SESSIONS,categoryOf} from './catalogue-policy.mjs';
import {createNarrationTimeline} from './narration-timeline.mjs';
export function validateCandidate(s,bytes){
 if(!validSessionId(s?.id)||typeof s.title!=='string'||!s.title.trim()||s.title.length>120||!Number.isInteger(s.duration)||s.duration<1||s.duration>3600||!Array.isArray(s.cues))throw Error('Invalid session');
 if(s.mode==='recorded'){if(!validRecordedSession(s))throw Error('Invalid recorded session');}else if(categoryOf(s.id)!=='soundscapes'||s.cues.length)createNarrationTimeline(s);
 if(!bytes.length||createHash('sha256').update(bytes).digest('hex')!==s.sha256)throw Error('Audio checksum mismatch');
 if(s.commercialRightsVerified!==true||s.approved!==true||!acceptanceComplete(s)||!['reviewer','rightsEvidence','source','creator'].every(k=>typeof s[k]==='string'&&s[k].trim()))throw Error('Release evidence incomplete');
 return {id:s.id,title:s.title,duration:s.duration,cues:s.cues,approved:true,...(s.mode==='recorded'?{mode:s.mode,creator:s.creator,attribution:s.attribution}:{})};
}
export function verifyAudio(path,duration){
 const result=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','format=duration:stream=codec_name,codec_type','-of','json',path],{encoding:'utf8',timeout:30000}));
 if(result.streams?.length!==1||result.streams[0].codec_name!=='mp3'||result.streams[0].codec_type!=='audio'||!Number.isFinite(Number(result.format?.duration))||Math.abs(Number(result.format.duration)-duration)>0.5)throw Error('Audio format or duration mismatch');
 execFileSync('ffmpeg',['-v','error','-xerror','-i',path,'-f','null','-'],{timeout:120000});
}
export async function prepare(input,output,{probe=verifyAudio}={}){
 const manifest=JSON.parse(await readFile(join(input,'release.json'),'utf8'));
 if(!Array.isArray(manifest)||!manifest.length||manifest.length>MAX_SESSIONS)throw Error('Invalid catalogue');
 const seen=new Set(),verified=[];
 for(const s of manifest){if(!validSessionId(s?.id)||seen.has(s.id))throw Error('Invalid or duplicate ID');seen.add(s.id);const bytes=await readFile(join(input,s.id+'.mp3'));const session=validateCandidate(s,bytes);probe(join(input,s.id+'.mp3'),s.duration);verified.push({session,bytes});}
 // Validate every entry before creating any output. No network or production writes.
 await mkdir(output,{recursive:false});
 await mkdir(join(output,'audio'));await mkdir(join(output,'sessions'));
 for(const {session,bytes} of verified){await writeFile(join(output,'audio',session.id+'.mp3'),bytes);await writeFile(join(output,'sessions',session.id+'.json'),JSON.stringify(session));}
 await writeFile(join(output,'catalogue.json'),JSON.stringify({approved:true,sessions:verified.map(({session:{id,title,duration}})=>({id,title,duration,approved:true}))}));
 await writeFile(join(output,'evidence.json'),JSON.stringify(manifest,null,2));
 await writeFile(join(output,'upload-plan.json'),JSON.stringify([...verified.flatMap(({session:s,bytes})=>[{file:'audio/'+s.id+'.mp3',key:'approved/audio/'+s.id+'.mp3',sha256:createHash('sha256').update(bytes).digest('hex'),contentType:'audio/mpeg',customMetadata:{approved:'true',commercialRightsVerified:'true'}},{file:'sessions/'+s.id+'.json',key:'approved/sessions/'+s.id+'.json',contentType:'application/json'}]),{file:'catalogue.json',key:'approved/catalogue.json',contentType:'application/json'}],null,2));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){await prepare(process.argv[2],process.argv[3]);}
