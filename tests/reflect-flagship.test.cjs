const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');
function runCases(make){
 const assert=(x)=>{if(!x)throw Error("assertion failed")};
 const rejects=f=>{let ok=false;try{f()}catch{ok=true}assert(ok)};
 const key="kindelora-private-reflection-v1",legacy=JSON.stringify({kind:"gratitude",text:"Synthetic existing note"});
 let n=0;
 const test=(f)=>{f();n++};
 const store=(raw=null)=>{const m=new Map(raw===null?[]:[[key,raw]]);return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)}};
 test(()=>{const s=store(legacy),j=make(s);assert(j.restore().text==="Synthetic existing note");assert(s.getItem(key)===legacy)});
 test(()=>{const s=store(legacy),j=make(s);rejects(()=>j.save("action","replacement"));assert(s.getItem(key)===legacy)});
 test(()=>{const s=store(legacy),j=make(s);j.restore();j.save("action"," updated ");assert(JSON.parse(s.getItem(key)).text==="updated")});
 test(()=>{const s=store(),j=make(s);j.save("intention","new");assert(JSON.parse(s.getItem(key)).text==="new")});
 test(()=>{const s=store(legacy),j=make(s);j.restore();s.setItem(key,JSON.stringify({kind:"action",text:"other tab"}));rejects(()=>j.save("action","mine"));assert(JSON.parse(s.getItem(key)).text==="other tab")});
 test(()=>{const s=store(legacy),j=make(s);j.restore();j.reset();rejects(()=>j.save("action","hidden page"));assert(s.getItem(key)===legacy)});
 test(()=>{const s=store(legacy),j=make(s);j.clear();assert(s.getItem(key)===null)});
 test(()=>{const s=store("not-json"),j=make(s);rejects(()=>j.restore());rejects(()=>j.save("action","replacement"));assert(s.getItem(key)==="not-json")});
 test(()=>{const s=store(),j=make(s);rejects(()=>j.save("bad","note"));rejects(()=>j.save("action"," "));rejects(()=>j.save("action","x".repeat(501)));assert(s.getItem(key)===null)});
 test(()=>{const s=store();s.setItem=()=>{};rejects(()=>make(s).save("action","note"))});
 test(()=>{const s=store(legacy);s.removeItem=()=>{};rejects(()=>make(s).clear());assert(s.getItem(key)===legacy)});
 test(()=>{const s=store();s.getItem=()=>{throw Error("blocked")};rejects(()=>make(s).restore());rejects(()=>make(s).save("action","note"));rejects(()=>make(s).clear())});
 return n;
}
test('legacy local reflection compatibility and storage failure cases',async()=>{const {createLocalReflection}=await import('../wellbeing/reflect-local.mjs');assert.equal(runCases(createLocalReflection),12);});
test('REFLECT is featured in Wellbeing while old anchor and audio gates remain',()=>{const home=fs.readFileSync('index.html','utf8'),editor=fs.readFileSync('wellbeing/reflect.html','utf8'),app=fs.readFileSync('app.js','utf8');assert.ok(home.indexOf('id="reflection"')>home.indexOf('id="wellbeing-showcase"')&&home.indexOf('id="reflection"')<home.indexOf('id="motivational-monday"'));assert.equal((home.match(/id="reflection"/g)||[]).length,1);assert.equal((home.match(/data-wb-category=/g)||[]).length,6);assert.ok(!home.includes('id="reflection-text"')&&!app.includes('getElementById("reflection-text")'));for(const p of ['index.html','wellbeing/member-hub.html','wellbeing-start.html','my-kindelora.html'])assert.ok(fs.readFileSync(p,'utf8').includes('href="/wellbeing/reflect.html"'));for(const id of ['reflection-kind','reflection-text','reflection-status','reflection-save','reflection-clear','reflection-restore'])assert.ok(editor.includes('id="'+id+'"'));assert.ok(editor.includes('maxlength="500"')&&editor.includes('not encrypted'));assert.ok(!/https?:\/\//.test(editor));assert.ok(!/\bfetch\s*\(/.test(fs.readFileSync('wellbeing/reflect-local.mjs','utf8')));assert.ok(fs.readFileSync('sw.js','utf8').includes('listening-collections|reflect|reflect-local'));assert.ok(fs.readFileSync('_headers','utf8').includes("connect-src 'none'"));});
