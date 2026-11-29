import test from 'node:test';
import assert from 'node:assert/strict';
import {createSessionController} from './session-controller.mjs';
function fixture(){
 const calls=[], cues=[];
 const voice={available:true,enable(){calls.push('enable')},disable(){calls.push('disable')},stop(){calls.push('stop')},speak(t){calls.push(t)}};
 const player=createSessionController({duration:20,cues:[[0,'Welcome'],[10,'Relax']]},{voice,onCue:t=>cues.push(t)});
 return {player,calls,cues};
}
test('idle player emits no narration and audio requires explicit opt-in',()=>{
 const {player,calls}=fixture();player.tick(0);assert.deepEqual(calls,[]);
 player.start();assert.equal(calls.includes('enable'),false);
 player.stop();player.start({audio:true});assert.equal(calls.includes('enable'),true);
});
test('pause and stop silence narration and suppress subsequent ticks',()=>{
 const {player,calls,cues}=fixture();player.start({audio:true});player.pause();
 const n=calls.length;player.tick(10);assert.equal(calls.length,n);assert.deepEqual(cues,[]);
 player.resume();player.stop();const m=calls.length;player.tick(10);assert.equal(calls.length,m);
});
test('completion disables audio and prevents further narration',()=>{
 const {player,calls}=fixture();player.start({audio:true});player.tick(20);
 assert.equal(calls.at(-1),'disable');const n=calls.length;player.tick(21);assert.equal(calls.length,n);
});
