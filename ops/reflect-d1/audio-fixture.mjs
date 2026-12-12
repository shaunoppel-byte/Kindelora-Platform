// Offline engineering fixture only: never invoke with real member text.
import {summarizePeriod,createNarrationReview} from './period-summary.mjs';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const entries=[{entry:'a',day:'2026-12-07',text:'Fictional reflection: I enjoyed a quiet morning.'},{entry:'b',day:'2026-12-12',text:'Fictional reflection: I celebrated a small victory.'}];
const dir=mkdtempSync(join(tmpdir(),'reflect-audio-'));
function run(cmd,args,input){const r=spawnSync(cmd,args,{input,encoding:'utf8',timeout:30000});assert.equal(r.status,0,r.stderr);return r.stdout;}
try{for(const kind of ['week','month']){
 const report=summarizePeriod(entries,{kind,start:kind==='week'?'2026-12-07':'2026-12-01',selected:['a','b']});
 const review=createNarrationReview({getReport:()=>report,isUnlocked:()=>true});const text=review.review();review.approve(true);assert.equal(review.handoff(true),text);
 const wav=join(dir,kind+'.wav'),mp3=join(dir,kind+'.mp3');
 run('espeak',['-v','en-us','-s','145','-w',wav,'--stdin'],text);
 run('ffmpeg',['-nostdin','-v','error','-i',wav,'-map_metadata','-1','-c:a','libmp3lame','-b:a','96k',mp3]);
 const info=JSON.parse(run('ffprobe',['-v','error','-show_streams','-show_format','-of','json',mp3]));
 assert.equal(info.streams.length,1);assert.equal(info.streams[0].codec_name,'mp3');assert.ok(Number(info.format.duration)>2);assert.ok(Number(info.format.size)>1000);
 run('ffmpeg',['-nostdin','-v','error','-i',mp3,'-f','null','-']);
 console.log(`${kind}: valid decodable MP3, ${info.format.duration}s, ${info.format.size} bytes; local fixture voice, not SEREN`);
}}finally{rmSync(dir,{recursive:true,force:true});}
