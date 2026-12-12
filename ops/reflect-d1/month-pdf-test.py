from pathlib import Path
import subprocess, tempfile
import fitz
from playwright.sync_api import sync_playwright
root=Path(__file__).parent
html=subprocess.check_output(['node',str(root/'month-pdf-fixture.mjs')],text=True)
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox']);page=b.new_page(service_workers='block');requests=[];errors=[]
 page.on('pageerror',lambda e: errors.append(str(e)));page.route('**/*',lambda r:(requests.append(r.request.url),r.abort()));page.set_content(html)
 assert page.locator('script').count()==0
 dest=Path(tmp)/'month.pdf';page.pdf(path=str(dest),prefer_css_page_size=True,print_background=True,display_header_footer=False)
 with fitz.open(dest) as doc:
  text='\n'.join(pg.get_text() for pg in doc)
  assert all(abs(pg.rect.width-595.28)<2 and abs(pg.rect.height-841.89)<2 for pg in doc)
  for phrase in ['MY MONTH IN REFLECTION','2026-12-01','2026-12-31','Fictional sample for product quality assurance.','<script>literal words</script>','Café','I celebrated a small victory.','outside the private journal vault']:assert phrase in text,phrase
  assert 'PRIVATE_UNSELECTED_SENTINEL' not in text and 'opaque-' not in text
  for pg in doc:
   for block in pg.get_text('blocks'):
    x0,y0,x1,y1=block[:4];assert 0<=x0<=x1<=pg.rect.width and 0<=y0<=y1<=pg.rect.height
  assert not requests and not errors
  print(f'month: PASS, {len(doc)} A4 pages; no network or page errors')
 b.close()
