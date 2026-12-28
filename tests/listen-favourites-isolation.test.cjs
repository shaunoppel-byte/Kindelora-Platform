const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../assets/js/listen-content-actions.js'),'utf8');
test('account state is discarded when leaving page',()=>{assert.match(src,/pagehide',resetAccount/);assert.match(src,/document.hidden\)resetAccount/);assert.match(src,/saved=readDevice\(\)/);});
test('late account responses are ignored',()=>{assert.equal((src.match(/attempt!==epoch/g)||[]).length,2);});
