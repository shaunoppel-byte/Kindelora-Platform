# Secure-origin fictional-only integration; isolated loopback server and no remote requests.
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
import re, shutil, subprocess, tempfile
from playwright.sync_api import sync_playwright, expect
root=Path(__file__).parent
exact='My Week in Reflection.\n\nFrom 2026-12-07 to 2026-12-13.\n\nPersonal reflection draft based on selected loaded entries.\n\nFictional approved reflection.'
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*args): pass
with tempfile.TemporaryDirectory() as work:
 dest=Path(work);ops=root.parent;target=dest/'reflect-d1';target.mkdir()
 def copy_module(source):
  source=source.resolve()
  if not source.is_relative_to(ops.resolve()) or source.suffix!='.mjs':raise ValueError('Unexpected dependency')
  out=dest/source.relative_to(ops.resolve())
  if out.exists():return
  out.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(source,out)
  for relative in re.findall(r"from\s+['\"]([^'\"]+)['\"]",source.read_text()):
   if not relative.startswith('.'):raise ValueError('Unexpected nonlocal import')
   copy_module(source.parent/relative)
 copy_module(root/'reflection-library-fixture.mjs')
 html=(root/'period-review-fixture.html').read_text().replace("style-src 'unsafe-inline'","style-src 'unsafe-inline' 'self'; connect-src 'self'; media-src blob:")
 html=html.replace('</head>','<link rel="stylesheet" href="./reflection-library.css"></head>')
 marker='</div><p id="status"'
 assert html.count(marker)==1
 html=html.replace(marker,(root/'period-export-fixture.html').read_text()+(root/'reflection-library-fragment.html').read_text()+marker)
 html=html.replace('./period-review-fixture.mjs','./reflection-library-fixture.mjs')
 (target/'index.html').write_text(html);shutil.copyfile(root/'reflection-library.css',target/'reflection-library.css')
 wav=dest/'sample.wav'
 subprocess.run(['espeak','-v','en-us','-w',str(wav),'--stdin'],input=exact,text=True,check=True)
 subprocess.run(['ffmpeg','-nostdin','-v','error','-i',str(wav),'-c:a','libmp3lame','-b:a','96k',str(target/'fixture-sample.mp3')],check=True)
 wav.unlink()
 server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(dest)));thread=Thread(target=server.serve_forever,daemon=True);thread.start()
 origin=f'http://127.0.0.1:{server.server_port}'
 try:
  with sync_playwright() as p:
   browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--mute-audio'])
   for width in [320,393,1440]:
    context=browser.new_context(viewport={'width':width,'height':852},service_workers='block');page=context.new_page();errors=[];external=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    def route(r):
     if r.request.url.startswith(origin+'/'):r.continue_()
     else:external.append(r.request.url);r.abort()
    page.route('http://**/*',route);page.route('https://**/*',route)
    page.goto(origin+'/reflect-d1/index.html');expect(page.locator('html')).to_have_attribute('data-fixture-ready','true')
    lib=lambda name:page.locator('[data-library="'+name+'"]')
    expect(lib('save')).to_be_disabled();lib('refresh').click();expect(lib('list')).to_contain_text('No saved recordings yet.')
    page.click('#load');page.locator('#choices label').filter(has_text='literal words').locator('input').check()
    page.locator('#draft').fill('Fictional approved reflection.');page.click('#review');page.click('#approve');page.check('#audioConsent');page.click('#generateAudio')
    expect(page.locator('#exportStatus')).to_have_text('Recording ready.');expect(lib('save')).to_be_disabled()
    lib('saveConsent').check();expect(lib('save')).to_be_enabled();lib('save').click()
    expect(lib('status')).to_have_text('Recording saved to your private library.');expect(lib('save')).to_be_disabled()
    expect(lib('list').locator('button')).to_have_count(1);lib('list').locator('button').first.click()
    expect(lib('text')).to_contain_text('Fictional approved reflection.');expect(lib('text')).not_to_contain_text('small victory')
    assert page.locator('#library-audio').evaluate('(a)=>a.paused');lib('play').click();expect(lib('status')).to_have_text('Playing recording.')
    assert page.locator('#library-audio').evaluate('(a)=>!a.paused');lib('pause').click();expect(lib('status')).to_have_text('Recording paused.')
    lib('speed').select_option('1.25');expect(lib('status')).to_have_text('Playback speed updated.');assert page.locator('#library-audio').evaluate('(a)=>a.playbackRate===1.25')
    expect(lib('remove')).to_be_disabled();lib('deleteConsent').check();lib('remove').click();expect(lib('status')).to_have_text('Recording deleted.')
    expect(lib('selected')).to_be_hidden();expect(lib('text')).to_have_text('');assert page.locator('#library-audio').evaluate('(a)=>!a.hasAttribute("src")')
    expect(lib('list')).to_contain_text('No saved recordings yet.');page.locator('#draft').fill('Changed fictional reflection.');expect(lib('save')).to_be_disabled()
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1');page.click('#lock');expect(lib('body')).to_be_hidden();expect(lib('status')).to_contain_text('locked')
    assert not errors and not external,(errors,external);print(f'{width}: fictional encrypted client archive, consent, playback, delete, edit, lock PASS');context.close()
   browser.close()
 finally:
  server.shutdown();server.server_close();thread.join()
