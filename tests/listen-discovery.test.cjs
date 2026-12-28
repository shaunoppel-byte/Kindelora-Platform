const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const code=fs.readFileSync(path.join(__dirname,'../assets/js/listen-discovery.js'),'utf8');
function harness(){
 const item=(textContent)=>({textContent,hidden:false,episode:{open:false},querySelector(){return this.episode}});
 const items=[item('Confidence through practice'),item('Gratitude without pretending')];
 const group={hidden:false,open:false,querySelector:()=>({textContent:'Personal growth'}),querySelectorAll:()=>items};
 const input={value:'',addEventListener(n,fn){this.change=fn},focus(){this.focused=true}};
 const clear={addEventListener(n,fn){this.click=fn}},root={hidden:true},status={textContent:''};
 const nodes={'listen-discovery':root,'listen-search':input,'listen-clear':clear,'listen-results':status};
 vm.runInNewContext(code,{document:{getElementById:id=>nodes[id],querySelectorAll:()=>[group]}});
 return {items,group,input,clear,root,status,search(value){input.value=value;input.change()}};
}
test('LISTEN initial catalogue remains available',()=>{const h=harness();assert.equal(h.root.hidden,false);assert.match(h.status.textContent,/2 reading previews/);});
test('LISTEN multiword search opens matching episode',()=>{const h=harness();h.search('CONFIDENCE practice');assert.equal(h.items[0].hidden,false);assert.equal(h.items[0].episode.open,true);assert.equal(h.items[1].hidden,true);assert.equal(h.group.open,true);});
test('LISTEN no results and clear restore catalogue',()=>{const h=harness();h.search('unmatched');assert.equal(h.group.hidden,true);assert.match(h.status.textContent,/0 reading previews/);h.clear.click();assert.equal(h.group.hidden,false);assert.equal(h.input.focused,true);assert.ok(h.items.every(x=>!x.hidden));});
test('LISTEN series search and truthful availability',()=>{const h=harness();h.search('personal growth');assert.ok(h.items.every(x=>!x.hidden));assert.match(h.status.textContent,/No podcast recordings/);});
test('LISTEN missing controls safely retain static content',()=>{vm.runInNewContext(code,{document:{getElementById:()=>null}});});
