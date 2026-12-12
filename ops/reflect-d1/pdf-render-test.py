from pathlib import Path
import subprocess, tempfile, re
import fitz
from playwright.sync_api import sync_playwright
root=Path(__file__).parent
with tempfile.TemporaryDirectory() as tmp, sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
 for kind in ['week','story','long']:
  html=subprocess.check_output(['node',str(root/'pdf-fixture.mjs'),kind],text=True)
  context=b.new_context(service_workers='block');page=context.new_page();requests=[];errors=[]
  page.on('pageerror',lambda e: errors.append(str(e)));page.route('**/*',lambda r:(requests.append(r.request.url),r.abort()))
  page.set_content(html);assert page.locator('script').count()==0
  dest=Path(tmp)/f'{kind}.pdf';page.pdf(path=str(dest),prefer_css_page_size=True,print_background=True,display_header_footer=False)
  doc=fitz.open(dest);text='\n'.join(pg.get_text() for pg in doc)
  assert all(abs(pg.rect.width-595.28)<2 and abs(pg.rect.height-841.89)<2 for pg in doc)
  assert 'Fictional sample for product quality assurance.' in text
  assert 'outside the private journal vault' in text
  assert 'PRIVATE_UNSELECTED_SENTINEL' not in text and 'opaque-' not in text
  if kind=='week': assert 'MY WEEK IN REFLECTION' in text and '2026-12-07' in text and '2026-12-13' in text
  if kind=='story': assert 'MY LIFE STORY' in text and 'Undated' in text and 'A moment worth keeping.' in text
  if kind in ('week','story'): assert '<script>literal words</script>' in text and 'Café' in text and 'I celebrated a small victory.' in text
  if kind=='long':
   assert len(doc)>1
   assert re.findall(r'Memory (\d{3}):',text)==[f'{i:03d}' for i in range(1,181)]
  for pg in doc:
   for block in pg.get_text('blocks'):
    x0,y0,x1,y1=block[:4];assert 0<=x0<=x1<=pg.rect.width and 0<=y0<=y1<=pg.rect.height,(kind,block)
  assert not requests and not errors,(requests,errors)
  print(f'{kind}: PASS, {len(doc)} A4 pages; no network or page errors')
  doc.close();context.close()
 b.close()
