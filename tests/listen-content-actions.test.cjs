const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../assets/js/listen-content-actions.js'),'utf8');
test('script parses and uses canonical public URL',()=>{assert.doesNotThrow(()=>new Function(source));assert.match(source,/https:\/\/kindelora\.pages\.dev\/listen\.html/);});
test('sharing handles hash changes and clipboard failure',()=>{assert.match(source,/addEventListener\('hashchange',openShared\)/);assert.match(source,/Copy unavailable/);});
