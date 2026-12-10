const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');
function runCases(make){
 const assert=x=>{if(!x)throw Error("assertion failed")};
 const rejects=f=>{let ok=false;try{f()}catch{ok=true}assert(ok)};
 const key="kindelora-private-reflection-v1",legacy=JSON.stringify({kind:"gratitude",text:"Synthetic existing note"});
 let n=0;const test=f=>{f();n++};
 const store=(raw=null)=>{const m=new Map(raw===null?[]:[[key,raw]]);return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)}};
 test(()=>{const s=store(legacy),j=make(s);assert(j.restore().text==="Synthetic existing note");assert(s.getItem(key)===legacy)});
 test(()=>{const s=store(legacy),j=make(s);rejects(()=>j.save("action","replacement"));assert(s.getItem(key)===legacy)});
 test(()=>{const s=store(legacy),j=make(s);j.restore();j.save("action"," updated ");assert(JSON.parse(s.getItem(key)).text==="updated")});
 test(()=>{const s=store(),j=make(s);j.save("intention","new");assert(JSON.parse(s.getItem(key)).text==="new")});
 test(()=>{const s=store(legacy),j=make(s);j.restore();s.setItem(key,JSON.stringify({kind:"action",text:"other tab"}));rejects(()=>j.save("action","mine"));assert(JSON.parse(s.getItem(key)).text==="other tab")});
 test(()=>{const s=store(legacy),j=make(s);j.restore();j.reset();rejects(()=>j.save("action","hidden page"));assert(s.getItem(key)===legacy)});
 test(()=>{const s=store(legacy),j=make(s);j.clear(j.prepareDelete());assert(s.getItem(key)===null)});
 test(()=>{const s=store("not-json"),j=make(s);rejects(()=>j.restore());rejects(()=>j.save("action","replacement"));assert(s.getItem(key)==="not-json")});
 test(()=>{const s=store(),j=make(s);rejects(()=>j.save("bad","note"));rejects(()=>j.save("action"," "));rejects(()=>j.save("action","x".repeat(501)));assert(s.getItem(key)===null)});
 test(()=>{const s=store();s.setItem=()=>{};rejects(()=>make(s).save("action","note"))});
 test(()=>{const s=store(legacy);s.removeItem=()=>{};const j=make(s);rejects(()=>j.clear(j.prepareDelete()));assert(s.getItem(key)===legacy)});
 test(()=>{const s=store();s.getItem=()=>{throw Error("blocked")};const j=make(s);rejects(()=>j.restore());rejects(()=>j.save("action","note"));rejects(()=>j.prepareDelete())});
 test(()=>{const s=store(legacy),j=make(s);rejects(()=>j.clear({}));assert(s.getItem(key)===legacy)});
 test(()=>{const s=store(legacy),j=make(s),t=j.prepareDelete();s.setItem(key,"changed");rejects(()=>j.clear(t));assert(s.getItem(key)==="changed")});
 test(()=>{const s=store(legacy),j=make(s);j.restore();s.setItem(key,"changed");rejects(()=>j.prepareDelete());assert(s.getItem(key)==="changed")});
 test(()=>{const s=store(legacy),j=make(s),t=j.prepareDelete();j.cancelDelete();rejects(()=>j.clear(t));assert(s.getItem(key)===legacy)});
 test(()=>{const s=store(legacy),j=make(s),t=j.prepareDelete();j.reset();rejects(()=>j.clear(t));assert(s.getItem(key)===legacy)});
 test(()=>{const s=store(legacy),j=make(s),t=j.prepareDelete();j.clear(t);rejects(()=>j.clear(t));assert(s.getItem(key)===null)});
 test(()=>{const s=store("not-json"),j=make(s);j.clear(j.prepareDelete());assert(s.getItem(key)===null)});
 return n;
}
function runUiCases(mount){
 let n=0;const assert=x=>{if(!x)throw Error("UI assertion failed")};const test=f=>{f();n++};
 const setup=()=>{
  const key="kindelora-private-reflection-v1";let raw=JSON.stringify({kind:"gratitude",text:"Existing synthetic note"}),allow=false;
  const ids={};for(const id of ["reflection-kind","reflection-text","reflection-status","reflection-restore","reflection-save","reflection-clear","reflection-count"])ids[id]={value:"",textContent:"",disabled:true,events:{},addEventListener(n,f){this.events[n]=f}};
  ids["reflection-kind"].value="intention";
  const de={},we={};const doc={hidden:false,getElementById:id=>ids[id],addEventListener:(n,f)=>de[n]=f};
  const win={localStorage:{getItem:k=>raw,setItem:(k,v)=>{raw=v},removeItem:()=>{raw=null}},confirm:()=>allow,addEventListener:(n,f)=>we[n]=f};
  mount(doc,win);
  return {ids,doc,de,we,raw:()=>raw,allow:v=>{allow=v},click:id=>ids[id].events.click(),edit:text=>{ids["reflection-text"].value=text;ids["reflection-text"].events.input()}};
 };
 test(()=>{const h=setup();assert(h.ids["reflection-text"].value==="");assert(h.ids["reflection-count"].textContent==="0 / 500 characters");assert(!h.ids["reflection-save"].disabled)});
 test(()=>{const h=setup();h.click("reflection-restore");assert(h.ids["reflection-text"].value==="Existing synthetic note");assert(h.ids["reflection-count"].textContent==="23 / 500 characters")});
 test(()=>{const h=setup();h.edit("new");h.click("reflection-restore");assert(h.ids["reflection-text"].value==="new");h.allow(true);h.click("reflection-restore");assert(h.ids["reflection-text"].value==="Existing synthetic note")});
 test(()=>{const h=setup();h.edit("new");h.click("reflection-save");assert(JSON.parse(h.raw()).text==="Existing synthetic note");h.allow(true);h.click("reflection-restore");h.edit(" corrected ");h.click("reflection-save");assert(JSON.parse(h.raw()).text==="corrected");assert(h.ids["reflection-count"].textContent==="9 / 500 characters")});
 test(()=>{const h=setup();h.click("reflection-clear");assert(h.raw()!==null);h.allow(true);h.click("reflection-clear");assert(h.raw()===null);assert(h.ids["reflection-count"].textContent==="0 / 500 characters")});
 test(()=>{const h=setup();h.edit("unsaved");h.doc.hidden=true;h.de.visibilitychange();assert(h.ids["reflection-text"].value==="");assert(h.ids["reflection-status"].textContent.includes("Unsaved words were cleared"));assert(h.raw()!==null)});
 test(()=>{const h=setup();h.click("reflection-restore");h.we.storage({key:"kindelora-private-reflection-v1"});assert(h.ids["reflection-text"].value==="");assert(h.ids["reflection-status"].textContent.includes("another tab"))});
 test(()=>{const h=setup();h.click("reflection-restore");h.we.pagehide();assert(h.ids["reflection-text"].value==="");assert(h.raw()!==null)});
 return n;
}
test('legacy compatibility, storage and deletion consent',async()=>{const {createLocalReflection}=await import('../wellbeing/reflect-local.mjs');assert.equal(runCases(createLocalReflection),19);});
test('editor interaction lifecycle and no automatic restore',async()=>{const {mount}=await import('../wellbeing/reflect-local.mjs');assert.equal(runUiCases(mount),8);});
test('REFLECT is featured in Wellbeing while old anchor and audio gates remain',()=>{const home=fs.readFileSync('index.html','utf8'),editor=fs.readFileSync('wellbeing/reflect.html','utf8'),app=fs.readFileSync('app.js','utf8');assert.ok(home.indexOf('id="reflection"')>home.indexOf('id="wellbeing-showcase"')&&home.indexOf('id="reflection"')<home.indexOf('id="motivational-monday"'));assert.equal((home.match(/id="reflection"/g)||[]).length,1);assert.equal((home.match(/data-wb-category=/g)||[]).length,6);assert.ok(!home.includes('id="reflection-text"')&&!app.includes('getElementById("reflection-text")'));for(const p of ['index.html','wellbeing/member-hub.html','wellbeing-start.html','my-kindelora.html'])assert.ok(fs.readFileSync(p,'utf8').includes('href="/wellbeing/reflect.html"'));for(const id of ['reflection-kind','reflection-text','reflection-status','reflection-save','reflection-clear','reflection-restore'])assert.ok(editor.includes('id="'+id+'"'));assert.ok(editor.includes('maxlength="500"')&&editor.includes('not encrypted'));assert.ok(!/https?:\/\//.test(editor));assert.ok(!/\bfetch\s*\(/.test(fs.readFileSync('wellbeing/reflect-local.mjs','utf8')));assert.ok(fs.readFileSync('sw.js','utf8').includes('listening-collections|reflect|reflect-local'));assert.ok(fs.readFileSync('_headers','utf8').includes("connect-src 'none'"));});

test('all campaign pages mirror canonical REFLECT entry and pricing',()=>{const expected=fs.readFileSync('wellbeing-start.html','utf8').replace('<title>','<link rel="canonical" href="https://kindelora.pages.dev/wellbeing-start"><title>');for(const channel of ['tiktok','facebook','instagram','whatsapp'])for(const p of ['discover-'+channel+'.html','discover/'+channel+'/index.html'])assert.equal(fs.readFileSync(p,'utf8'),expected);});
