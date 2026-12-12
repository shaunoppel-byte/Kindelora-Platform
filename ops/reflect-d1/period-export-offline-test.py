# Fictional offline integration: no real speech engine, account or native print dialog.
from pathlib import Path
import base64, json, subprocess, tempfile
import fitz
from playwright.sync_api import sync_playwright,expect
root=Path(__file__).parent
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as p:
 tmp=Path(tmp);wav=tmp/'sample.wav';mp3=tmp/'sample.mp3'
 exact='My Week in Reflection.\n\nFrom 2026-12-07 to 2026-12-13.\n\nPersonal reflection draft based on selected loaded entries.\n\nFictional approved reflection.'
 subprocess.run(['espeak','-v','en-us','-w',str(wav),'--stdin'],input=exact,text=True,check=True)
 subprocess.run(['ffmpeg','-nostdin','-v','error','-i',str(wav),'-c:a','libmp3lame','-b:a','96k',str(mp3)],check=True)
 html=(root/'period-review-fixture.html').read_text().replace("script-src 'self'","script-src 'unsafe-inline'; media-src blob:")
 html=html.replace('</div><p id="status"',(root/'period-export-fixture.html').read_text()+'</div><p id="status"')
 parts=[]
 for file in ['timeline.mjs','period-summary.mjs','journal-review.mjs','print-review.mjs','reflection-digest.mjs','period-session.mjs','period-review-ui.mjs','period-audio.mjs','period-audio-browser.mjs','period-export-ui.mjs','period-review-fixture.mjs']:
  parts.append('\n'.join(line.removeprefix('export ') for line in (root/file).read_text().splitlines() if not line.startswith('import ')))
 script='\n'.join(parts).replace("mountPeriodReview(document.getElementById('root'),{model,session:createPeriodSession({model,isUnlocked:()=>unlocked})});",'''
 const session=createPeriodSession({model,isUnlocked:()=>unlocked});
 const audio=createPeriodAudio({session,isUnlocked:()=>unlocked,engine:{approvedLocal:true,licensed:true,render:async text=>{if(text!==EXACT)throw Error('Only exact fictional sample');return {mime:'audio/mpeg',bytes:Uint8Array.from(atob(DATA),c=>c.charCodeAt(0))};}},player:createBrowserAudioPlayer(document.querySelector('#recording'))});
 const exports=mountPeriodExports(document.querySelector('#root'),{session,audio,isUnlocked:()=>unlocked});
 mountPeriodReview(document.getElementById('root'),{model,session,onApproved:()=>exports.approve()});
 '''.replace('EXACT',json.dumps(exact)).replace('DATA',json.dumps(base64.b64encode(mp3.read_bytes()).decode())))
 html=html.replace('<script type="module" src="./period-review-fixture.mjs"></script>','<script>'+script.replace('</script>',r'<\/script>')+'</script>')
 b=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--mute-audio'])
 for width in [320,393,1440]:
  ctx=b.new_context(viewport={'width':width,'height':852},accept_downloads=True,service_workers='block');page=ctx.new_page();errors=[];requests=[]
  page.on('pageerror',lambda e:errors.append(str(e)));page.route('http://**/*',lambda r:(requests.append(r.request.url),r.abort()));page.route('https://**/*',lambda r:(requests.append(r.request.url),r.abort()));page.set_content(html)
  page.click('#load');expect(page.locator('#exportPrint')).to_be_disabled();page.locator('#choices input').first.check();page.locator('#draft').fill('Fictional approved reflection.');page.click('#review');page.click('#approve');page.click('#exportPrint');expect(page.locator('#exportStatus')).to_contain_text('Action unavailable');page.check('#exportConsent')
  with page.expect_download() as d:page.click('#exportPrint')
  content=Path(d.value.path()).read_text();assert 'Fictional approved reflection.' in content and '&lt;script&gt;literal words&lt;/script&gt;' in content and 'small victory' not in content
  expect(page.locator('#exportPrint')).to_be_disabled();printpage=ctx.new_page();printpage.set_content(content);pdf=tmp/f'{width}.pdf';printpage.pdf(path=str(pdf),prefer_css_page_size=True,print_background=True)
  with fitz.open(pdf) as doc:
   text='\n'.join(pg.get_text() for pg in doc);assert 'Fictional approved reflection.' in text and 'small victory' not in text and 'outside the private journal vault' in text
  printpage.close();page.bring_to_front();page.check('#audioConsent');page.click('#generateAudio');expect(page.locator('#exportStatus')).to_have_text('Recording ready.');page.click('#playAudio');assert page.locator('#recording').evaluate('(a)=>!a.paused');page.click('#pauseAudio');assert page.locator('#recording').evaluate('(a)=>a.paused');page.select_option('#speedAudio','1.25');assert page.locator('#recording').evaluate('(a)=>a.playbackRate===1.25');page.check('#exportConsent')
  with page.expect_download() as d:page.click('#exportAudio')
  assert Path(d.value.path()).read_bytes()==mp3.read_bytes();page.locator('#draft').fill('Changed fictional reflection.');expect(page.locator('#exportAudio')).to_be_disabled();assert page.locator('#recording').evaluate('(a)=>!a.hasAttribute("src")');assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1');page.click('#lock');expect(page.locator('#content')).to_be_hidden();assert not requests and not errors,(requests,errors);print(f'{width}: consent, printable handoff, PDF render, exact sample playback/download, edit and lock PASS');ctx.close()
 b.close()
