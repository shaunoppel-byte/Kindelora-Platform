# Offline browser fixture: uses locally generated fictional audio, no production voice or secure-origin vault.
from pathlib import Path
import base64, json, subprocess, tempfile
from playwright.sync_api import sync_playwright, expect
root=Path(__file__).parent
with tempfile.TemporaryDirectory() as tmp:
    wav=Path(tmp)/'sample.wav'; mp3=Path(tmp)/'sample.mp3'
    subprocess.run(['espeak','-v','en-us','-w',str(wav),'--stdin'],input='Fictional reflection. A small moment worth remembering.',text=True,check=True)
    subprocess.run(['ffmpeg','-nostdin','-v','error','-i',str(wav),'-c:a','libmp3lame','-b:a','96k',str(mp3)],check=True)
    data=base64.b64encode(mp3.read_bytes()).decode()
    sources='\n'.join((root/f).read_text().replace('export function ','function ') for f in ['period-audio.mjs','period-audio-browser.mjs'])
    script=sources+'''
    const audio=document.querySelector('audio'),listeners=new Set();let revision=1,approved=true;
    audio.addEventListener('timeupdate',()=>{if(audio.currentTime>0.1)document.querySelector('#progress').textContent='Playing';if(Math.abs(audio.currentTime-1)<0.2)document.querySelector('#position').textContent='Seeked';});
    const session={onInvalidate:fn=>{listeners.add(fn);return ()=>listeners.delete(fn)},revision:()=>revision,handoffNarration:()=>{if(!approved)throw Error('approval');approved=false;return 'Fictional reflection. A small moment worth remembering.'}};
    const c=createPeriodAudio({session,isUnlocked:()=>true,engine:{approvedLocal:true,licensed:true,render:async()=>({mime:'audio/mpeg',bytes:Uint8Array.from(atob(DATA),x=>x.charCodeAt(0))})},player:createBrowserAudioPlayer(audio)});
    document.querySelector('#generate').onclick=async()=>{await c.generate(true);document.querySelector('#state').textContent='Ready';};
    document.querySelector('#play').onclick=async()=>{await c.play();};document.querySelector('#pause').onclick=()=>c.pause();
    document.querySelector('#seek').onclick=()=>c.seek(1);document.querySelector('#rate').onclick=()=>c.rate(1.25);
    let cleanup;document.querySelector('#download').onclick=()=>{cleanup=handoffBrowserDownload(c.download(true));};
    document.querySelector('#lock').onclick=()=>{revision++;for(const fn of listeners)fn();cleanup?.();document.querySelector('#state').textContent='Locked';};
    '''.replace('DATA',json.dumps(data))
    html='<!doctype html><meta charset=utf-8><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; media-src blob:"><audio></audio><button id="generate">Generate sample</button><button id="play">Play</button><button id="pause">Pause</button><button id="seek">Seek</button><button id="rate">Speed</button><button id="download">Download</button><button id="lock">Lock</button><p id="state"></p><p id="progress"></p><p id="position"></p><script>'+script+'</script>'
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--mute-audio'])
        context=browser.new_context(accept_downloads=True,service_workers='block');page=context.new_page();errors=[];requests=[]
        page.on('pageerror',lambda e: errors.append(str(e)));page.route('http://**/*',lambda r:(requests.append(r.request.url),r.abort()));page.route('https://**/*',lambda r:(requests.append(r.request.url),r.abort()));page.set_content(html)
        page.click('#generate');expect(page.locator('#state')).to_have_text('Ready');assert page.locator('audio').evaluate('(a)=>a.duration>2')
        page.click('#play');expect(page.locator('#progress')).to_have_text('Playing');page.click('#pause');assert page.locator('audio').evaluate('(a)=>a.paused')
        page.click('#seek');expect(page.locator('#position')).to_have_text('Seeked');page.click('#rate');assert page.locator('audio').evaluate('(a)=>a.playbackRate===1.25')
        with page.expect_download() as d:page.click('#download')
        downloaded=d.value;assert downloaded.suggested_filename=='reflect-personal-reflection.mp3';assert Path(downloaded.path()).read_bytes()==mp3.read_bytes()
        page.click('#lock');assert page.locator('audio').evaluate('(a)=>a.paused&&!a.hasAttribute("src")');assert not errors,errors;assert not requests,requests
        print('Offline browser: actual MP3 playback, pause, seek, speed, byte-identical download and lock disposal PASS; zero HTTP(S) requests')
        browser.close()
