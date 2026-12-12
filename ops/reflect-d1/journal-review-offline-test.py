from pathlib import Path
from playwright.sync_api import sync_playwright,expect
root=Path(__file__).parent
html=(root/'journal-review-fixture.html').read_text().replace("script-src 'self'","script-src 'unsafe-inline'")
# Offline test adapts modules to a single inline script; no native module/CSP proof.
parts=[]
for file in ['timeline.mjs','journal-review.mjs','journal-review-ui.mjs','journal-review-fixture.mjs']:
 parts.append('\n'.join(line.removeprefix('export ') for line in (root/file).read_text().splitlines() if not line.startswith('import ')))
html=html.replace('<script type="module" src="./journal-review-fixture.mjs"></script>','<script>'+ '\n'.join(parts).replace('</script>', r'<\/script>') +'</script>')
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
 for w,h in [(320,640),(393,852),(1440,900)]:
  ctx=b.new_context(viewport={'width':w,'height':h},service_workers='block');page=ctx.new_page();errors=[];requests=[]
  page.on('pageerror',lambda e: errors.append(str(e)));page.route('**/*',lambda r:(requests.append(r.request.url),r.abort()));page.set_content(html)
  page.click('#load');expect(page.locator('#coverage')).to_contain_text('2 loaded entries');expect(page.locator('#load')).to_be_disabled();page.get_by_role('button',name='2026-12-07, 1 loaded entries',exact=True).click();expect(page.locator('#dayEntries')).to_contain_text('Fictional <script>memory</script> 🌿');expect(page.locator('#report')).not_to_contain_text('Fictional <script>memory</script>');page.locator('#choices input').first.check();expect(page.locator('#report')).to_contain_text('Fictional <script>memory</script> 🌿');page.locator('#week').fill('2026-12-14');expect(page.locator('#report')).not_to_contain_text('Fictional <script>memory</script>');assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1');page.click('#lock');expect(page.locator('#content')).to_be_hidden();expect(page.locator('#dayEntries')).to_be_empty();expect(page.locator('#report')).to_be_empty();assert not requests,requests;assert not errors,errors;print(f'{w}x{h}: offline DOM PASS');ctx.close()
 b.close()
