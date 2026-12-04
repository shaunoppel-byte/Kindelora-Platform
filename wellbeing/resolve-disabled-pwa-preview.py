"""Read-only selection of the verified disabled Preview's exact immutable origin."""
import os, json, re, sys, urllib.request, urllib.error
from importlib import import_module
from html.parser import HTMLParser
retire=import_module("retire-synthetic-preview")
guard=import_module("upload-approved-six")
class Links(HTMLParser):
    def __init__(self): super().__init__(); self.manifest=[]
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if tag=="link" and "manifest" in a.get("rel","").split(): self.manifest.append(a.get("href"))
def main():
    account=os.environ["CF_ACCOUNT"]; pages=os.environ["PAGES_TOKEN"]; resources=os.environ["RESOURCE_TOKEN"]
    guard.require(re.fullmatch(r"[a-fA-F0-9]{32}",account) and pages and resources,"Missing account credentials")
    before=guard.check_config(account,pages,resources)
    opener=urllib.request.build_opener(guard.NoRedirect())
    def api(path):
        req=urllib.request.Request("https://api.cloudflare.com/client/v4/accounts/"+account+retire.PROJECT+path,headers={"Authorization":"Bearer "+pages,"User-Agent":"KINDELORA-QA/1.0"})
        with opener.open(req,timeout=30) as r: response=json.load(r)
        guard.require(response.get("success") is True,"Cloudflare read failed")
        return response["result"]
    def fetch(url):
        req=urllib.request.Request(url,headers={"User-Agent":"KINDELORA-QA/1.0 (+https://kindelora.pages.dev)","Cache-Control":"no-store"})
        try: r=opener.open(req,timeout=25)
        except urllib.error.HTTPError as e: r=e
        with r: return r.status,r.read(2_000_001)
    found=None
    for page in range(1,21):
        deps=api("/deployments?env=preview&per_page=25&page="+str(page))
        for d in deps:
            if not retire.owned(d): continue
            if (d.get("env_vars") or {}).get("KINDELORA_WELLBEING_RELEASE_APPROVED")!={"type":"plain_text","value":"false"}: continue
            stage=d.get("latest_stage") or {}
            if stage.get("name")!="deploy" or stage.get("status")!="success": continue
            found=api("/deployments/"+d["id"]); break
        if found or len(deps)<25: break
    guard.require(found is not None and retire.owned(found),"Verified disabled Preview deployment unavailable")
    guard.require((found.get("env_vars") or {}).get("KINDELORA_WELLBEING_RELEASE_APPROVED")=={"type":"plain_text","value":"false"},"Exact deployment flag mismatch")
    origin=found.get("url","").rstrip("/")
    guard.require(re.fullmatch(r"https://[a-z0-9-]+\.kindelora\.pages\.dev",origin),"Invalid deployment origin")
    status,body=fetch(origin+"/api/wellbeing/access")
    guard.require(status==503 and json.loads(body).get("reason")=="wellbeing_not_released","Disabled release guard not verified")
    status,body=fetch(origin+"/")
    print("Exact Preview homepage HTTP",status)
    guard.require(status==200 and len(body)<=2_000_000,"Homepage response invalid")
    parser=Links(); parser.feed(body.decode("utf-8"))
    guard.require("/manifest.webmanifest" in parser.manifest,"Homepage manifest link missing")
    status,body=fetch(origin+"/manifest.webmanifest")
    print("Exact Preview manifest HTTP",status)
    guard.require(status==200,"Manifest response invalid")
    manifest=json.loads(body)
    guard.require(manifest.get("start_url")=="/" and manifest.get("scope")=="/" and manifest.get("display")=="standalone","Manifest configuration mismatch")
    guard.require(guard.check_config(account,pages,resources)==before,"Configuration changed during read-only preflight")
    with open(os.environ["GITHUB_ENV"],"a") as out: out.write("QA_PREVIEW_ORIGIN="+origin+"\n")
    print("PASS: exact disabled Preview homepage, manifest and release guard verified; no remote writes")
if __name__=="__main__":
    try: main()
    except ValueError as e: sys.exit("BLOCKED: "+str(e))
    except urllib.error.HTTPError as e: sys.exit("BLOCKED: Cloudflare HTTP "+str(e.code))
    except Exception as e: sys.exit("BLOCKED: exact Preview resolution "+type(e).__name__)
