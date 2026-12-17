"""Static launch regressions: catch missing DOM IDs and misleading launch claims."""
from html.parser import HTMLParser
from pathlib import Path
import re
class IDs(HTMLParser):
    def __init__(self):
        super().__init__(); self.ids=set(); self.duplicates=[]
    def handle_starttag(self,tag,attrs):
        d=dict(attrs); value=d.get("id")
        if value:
            if value in self.ids:self.duplicates.append(value)
            self.ids.add(value)
home=Path("index.html").read_text(encoding="utf-8")
html=Path("experience-centre-preview.html").read_text(encoding="utf-8")
# app.js is intentionally attached only to the existing interactive Experience Centre.
if 'src="/app.js' not in html or 'src="/app.js' in home:raise SystemExit("Interactive runtime must load on its original controls only")
for href in ("/experience-centre-preview.html#daily","/discover-plus.html","/plus-account.html#register","/privacy.html","/terms.html"):
    if 'href="'+href+'"' not in home:raise SystemExit("Missing compact homepage entry: "+href)
plus=Path("discover-plus.html").read_text(encoding="utf-8")
payment=Path("plus-checkout.html").read_text(encoding="utf-8")
for plan in ("monthly","annual"):
    if 'href="/plus-checkout.html?plan='+plan+'"' not in plus:raise SystemExit("Missing guarded checkout discovery route: "+plan)
if 'id="plus-checkout-panel"' not in html or 'href="/discover-plus.html"' not in html:raise SystemExit("Missing legacy membership destination")
if 'id="plus-checkout-button"' in html:raise SystemExit("Embedded checkout remains in discovery")
js=Path("app.js").read_text(encoding="utf-8")
p=IDs();p.feed(html)
refs=set(re.findall(r'document\.getElementById\(["\']([^"\']+)["\']\)',js))
retired_checkout_ids={"plus-monthly-choice","plus-annual-choice","plus-selection-summary","plus-availability","plus-checkout-button"}
missing=sorted(refs-p.ids-retired_checkout_ids)
if missing:raise SystemExit("JavaScript refers to missing HTML IDs: "+", ".join(missing))
if p.duplicates:raise SystemExit("Duplicate HTML IDs: "+", ".join(p.duplicates))
if 'billing-monthly' in js or 'billing-annual' in js:raise SystemExit("Removed billing controls referenced by script")
if 'href="/privacy.html"' not in html:raise SystemExit("Privacy information link missing")
if 'href="/terms.html"' not in html:raise SystemExit("Terms information link missing")
print(f"Validated {len(refs)} JavaScript DOM IDs and {len(p.ids)} unique HTML IDs")

# Ensure every installable/offline asset is committed before deployment.
sw=Path("sw.js").read_text(encoding="utf-8")
assets=re.search(r'const ASSETS=\[([^\]]+)\]',sw)
if not assets:raise SystemExit("PWA precache list missing")
for asset in re.findall(r'"(/[^"]+)"',assets.group(1)):
    local="index.html" if asset=="/" else asset.lstrip("/")
    if not Path(local).is_file():raise SystemExit("Missing PWA asset: "+local)
for page in ("privacy.html","terms.html"):
    if not Path(page).is_file():raise SystemExit("Missing linked policy page: "+page)
if "prefers-reduced-motion:reduce" not in html:raise SystemExit("Reduced motion accessibility rule missing")
if "scroll-margin-top" not in html:raise SystemExit("Sticky header anchor offset missing")
print("Validated offline assets, policy links and accessibility CSS")

if not all(x in payment for x in ("$8.99","$89.99","17%",'id="monthly"','id="annual"')):raise SystemExit("KINDELORA Plus price display missing or outdated")
# Availability is determined by the current runtime, not a permanent prelaunch notice.
required_disclosures=(
    "Creating an account will never start a paid subscription.",
    "Review and explicitly approve payment.",
    "Your plan, final currency, amount and cancellation terms must be shown before you agree.",
    "Check current account and subscription availability on the dedicated PLUS page.",
)
for disclosure in required_disclosures:
    if disclosure not in html:raise SystemExit("Missing membership disclosure: "+disclosure)
if not re.search(r'<button\b[^>]*\bid="checkout-submit"[^>]*\bdisabled\b',payment):
    raise SystemExit("Checkout must be disabled until runtime readiness checks")
if not re.search(r'id="checkout-status"[^>]*>Checking payment availability\. No payment has been taken\.',payment):
    raise SystemExit("Checkout availability status missing")
checkout=Path("functions/api/plus/checkout.js").read_text(encoding="utf-8")
if "KINDELORA_PLUS_CHECKOUT_RELEASE_APPROVED" not in checkout or "status:503" not in checkout:
    raise SystemExit("Server checkout release guard missing")
print("Verified Plus pricing, payment consent, runtime availability and checkout release safeguards")
