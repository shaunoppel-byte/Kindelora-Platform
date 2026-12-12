# Offline browser harness: adapt ES modules for set_content; not native CSP/module acceptance.
from pathlib import Path
import os
from playwright.sync_api import sync_playwright,expect
root=Path(__file__).parent
html=(root/'period-review-fixture.html').read_text().replace("script-src 'self'","script-src 'unsafe-inline'")
parts=[]
for file in ['timeline.mjs','period-summary.mjs','journal-review.mjs','print-review.mjs','reflection-digest.mjs','period-session.mjs','period-review-ui.mjs','period-review-fixture.mjs']:
 parts.append('\n'.join(line.removeprefix('export ') for line in (root/file).read_text().splitlines() if not line.startswith('import ')))
html=html.replace('<script type="module" src="./period-review-fixture.mjs"></script>','<script>'+ '\n'.join(parts).replace('</script>',r'<\/script>')+'</script>')
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
 for w,h in [(320,640),(393,852),(1440,900)]:
  ctx=b.new_context(viewport={'width':w,'height':h},service_workers='block');page=ctx.new_page();errors=[];requests=[]
  page.on('pageerror',lambda e: errors.append(str(e)));page.route('**/*',lambda r:(requests.append(r.request.url),r.abort()));page.set_content(html)
  page.click('#load');expect(page.locator('#stats')).to_contain_text('2 entries');expect(page.locator('#approve')).to_be_disabled();page.locator('#choices input').first.check();page.click('#suggest');expect(page.locator('#draft')).to_have_value('2026-12-07\nFictional memory: a quiet morning. <script>literal words</script>');page.locator('#draft').fill('My edited fictional reflection.');page.click('#review');expect(page.locator('#preview')).to_contain_text('My edited fictional reflection.');expect(page.locator('#preview')).to_contain_text('<script>literal words</script>');expect(page.locator('#preview')).not_to_contain_text('small victory');page.click('#approve');expect(page.locator('#approved')).to_contain_text('Review approved');page.locator('#draft').fill('Changed fictional reflection.');expect(page.locator('#approve')).to_be_disabled();expect(page.locator('#preview')).to_be_empty();page.select_option('#kind','month');expect(page.locator('#stats')).to_contain_text('3 entries');expect(page.locator('#draft')).to_have_value('');page.locator('#choices input').last.check();page.click('#suggest');page.click('#review');expect(page.locator('#preview')).to_contain_text('month-end walk');assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1');os.environ.get('REFLECT_CAPTURE_FIXTURE') and page.screenshot(path='/tmp/reflect-period-ui-'+str(w)+'.png',full_page=True);page.click('#lock');expect(page.locator('#content')).to_be_hidden();expect(page.locator('#preview')).to_be_empty();expect(page.locator('#choices')).to_be_empty();expect(page.locator('#draft')).to_have_value('');assert not requests,requests;assert not errors,errors;print(f'{w}x{h}: integrated offline reflection view PASS');ctx.close()
 ctx=b.new_context(service_workers='block');page=ctx.new_page();page.set_content(html);page.click('#load');page.locator('#choices input').first.check();page.click('#review');expect(page.locator('#draftInfo')).to_contain_text('Write or suggest');page.click('#suggest');page.click('#review');page.click('#approve');page.locator('#start').fill('2026-12-08');expect(page.locator('#content')).to_be_hidden();expect(page.locator('#preview')).to_be_empty();expect(page.locator('#draft')).to_have_value('');print('Invalid period fails closed; blank draft recoverable: PASS');ctx.close()
 b.close()
