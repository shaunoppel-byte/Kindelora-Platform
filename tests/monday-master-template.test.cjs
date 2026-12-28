const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../motivational-monday.html'),'utf8');
test('guest and archive use shared master controls',()=>{assert.equal((html.match(/class="monday-tools"/g)||[]).length,2);assert.ok(html.includes('/assets/css/monday-master-template.css'));});
test('existing reader and guest hooks remain unique',()=>{for(const id of ['monday-player','narration-audio','message-text','monday-share','guest-monday-listen','guest-monday-pause','guest-monday-stop','guest-monday-share','guest-monday-copy'])assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);});
