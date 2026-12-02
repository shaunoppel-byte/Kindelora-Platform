import test from 'node:test';
import assert from 'node:assert/strict';
import {parseAudioRange,validAudioSize} from '../functions/api/wellbeing/audio.js';
test('bounded, open-ended, suffix and clipped ranges',()=>{
 for(const [value,offset,length] of [['bytes=0-0',0,1],['bytes=20-39',20,20],['bytes=90-',90,10],['bytes=-10',90,10],['bytes=-200',0,100],['bytes=95-999',95,5]])assert.deepEqual(parseAudioRange(value,100),{offset,length},value);
});
test('reject malformed, multiple, reversed, unsatisfiable and unsafe ranges',()=>{
 for(const value of ['bytes=-','bytes=-0','bytes=100-','bytes=20-10','bytes=0-1,4-5','items=0-1','bytes=9007199254740992-','bytes=1.5-2','bytes= -1'])assert.equal(parseAudioRange(value,100),null,value);
 for(const size of [0,-1,NaN,Infinity,1.5])assert.equal(parseAudioRange('bytes=0-',size),null);
});

test('private audio size must be a positive safe integer',()=>{for(const n of [0,-1,undefined,null,NaN,Infinity,1.5,'100',Number.MAX_SAFE_INTEGER+1])assert.equal(validAudioSize(n),false);for(const n of [1,100,Number.MAX_SAFE_INTEGER])assert.equal(validAudioSize(n),true);});
