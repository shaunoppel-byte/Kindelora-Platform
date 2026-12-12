# DOM-only QA: no secure-origin navigation, real identity, encryption or persistent storage.
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
root=Path(__file__).parent
parts=[(root/p).read_text().replace('export function ','function ') for p in ['reflection-library.mjs','reflection-library-ui.mjs']]
fixture='''
let unlocked=true,revision=1,events=new Set(),locks=new Set(),records=new Map(),plays=0,saves=0,disposes=0;
// Test-only deterministic identifier on about:blank. Never used in application code.
if(!crypto.randomUUID)Object.defineProperty(crypto,'randomUUID',{value:()=> 'fictional-test-'+(saves+1)});
const client={async listRecordings(){return {ids:[...records.keys()].sort(),nextCursor:null};},async readRecording(id){return {text:records.get(id),audio:Uint8Array.of(1,2,3,4)};},async deleteRecording(id,confirmed){if(!confirmed)throw Error('Consent');return {deleted:records.delete(id)};}};
const library=createReflectionLibrary({client,account:'fixture',active:()=> 'fixture',isUnlocked:()=>unlocked,player:{async load(){return {duration:10,async play(){plays++;},pause(){},rate(){},dispose(){disposes++;}};}}});
const session={revision:()=>revision,onInvalidate(fn){events.add(fn);return ()=>events.delete(fn);}};
const audio={async saveToVault(id,confirmed){if(!confirmed)throw Error('Consent');saves++;records.set(id,'Fictional approved reflection. <script>literal words</script>');return {record:id,created:true};},pause(){},lock(){}};
const view=mountReflectionLibrary(document.querySelector('.reflection-library'),{library,audio,session,isUnlocked:()=>unlocked,subscribeLock(fn){locks.add(fn);return ()=>locks.delete(fn);}});
window.fixture={ready:()=>view.recordingReady(),edit(){revision++;for(const f of events)f();},lock(){unlocked=false;for(const f of locks)f();},counts:()=>({plays,saves,disposes})};
'''
html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}'+(root/'reflection-library.css').read_text()+'</style>'+(root/'reflection-library-fragment.html').read_text()+'<script>'+('\n'.join(parts)+fixture).replace('</script>',r'<\/script>')+'</script>'
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--mute-audio'])
 for width in [320,393,1440]:
  context=b.new_context(viewport={'width':width,'height':852},service_workers='block');page=context.new_page();errors=[];requests=[]
  page.on('pageerror',lambda e:errors.append(str(e)));page.route('http://**/*',lambda r:(requests.append(r.request.url),r.abort()));page.route('https://**/*',lambda r:(requests.append(r.request.url),r.abort()))
  page.set_content(html);lib=lambda name:page.locator('[data-library="'+name+'"]')
  expect(lib('save')).to_be_disabled();lib('refresh').click();expect(lib('list')).to_contain_text('No saved recordings yet.')
  page.evaluate('fixture.ready()');expect(lib('save')).to_be_disabled();lib('saveConsent').check();expect(lib('save')).to_be_enabled();lib('save').click();expect(lib('status')).to_have_text('Recording saved to your private library.')
  page.evaluate('fixture.ready()');expect(lib('save')).to_be_disabled();assert page.evaluate('fixture.counts().saves')==1
  lib('list').locator('button').first.click();expect(lib('text')).to_have_text('Fictional approved reflection. <script>literal words</script>');assert lib('text').locator('script').count()==0;assert page.evaluate('fixture.counts().plays')==0
  lib('play').click();expect(lib('status')).to_have_text('Playing recording.');assert page.evaluate('fixture.counts().plays')==1
  lib('pause').click();expect(lib('status')).to_have_text('Recording paused.');lib('speed').select_option('1.25');expect(lib('status')).to_have_text('Playback speed updated.')
  assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1');expect(lib('remove')).to_be_disabled();lib('deleteConsent').check();lib('remove').click();expect(lib('status')).to_have_text('Recording deleted.');expect(lib('text')).to_have_text('');assert page.evaluate('fixture.counts().disposes')==1
  page.evaluate('fixture.edit();fixture.ready()');lib('saveConsent').check();page.evaluate('fixture.edit()');expect(lib('save')).to_be_disabled();expect(lib('saveConsent')).not_to_be_checked()
  page.evaluate('fixture.lock();fixture.edit()');expect(lib('body')).to_be_hidden();expect(lib('status')).to_contain_text('locked');expect(lib('text')).to_have_text('');assert not errors and not requests,(errors,requests)
  print(f'{width}: offline DOM consent, one-save guard, safe text, playback controls, deletion and lock PASS');context.close()
 b.close()
