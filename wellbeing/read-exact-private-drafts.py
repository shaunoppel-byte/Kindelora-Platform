"""Read-only exact private draft retrieval for ephemeral handler contract tests."""
import hashlib
import json
import os
import pathlib
import re
import sys
import urllib.error
import urllib.request

DRAFTS = {
    "breathe-01": "f6aa475ecf7dd18c996110a41bda965b52c8e93f3c2a7f2eae8f0e3dee30a9f6",
    "reset-01": "9778bb43503ebe0760bc195a017e340b41244753712ae61d521c7e99c6184620",
    "sleep-01": "0967a5d161196332d422da7ade180204c7297e4aed59c7e0b204e781b620919e",
}
ADDITIONAL = {
    "meditate-01": ("seren", "58ec4c4866ed0826fc9aa25f89c7c774adf62f967da1efb4fd216d4a84f0a729"),
    "daily-calm-01": ("seren", "120c0a1940e91290a45518beeae0524f2a32a1b569de1579d541f097e792ea70"),
    "soundscapes-01": ("nature", "acb01230839cf3b452a13ac746fd684b2acb8b3ab05e753d300fdcf42f8f0525"),
}
BUCKET = "kindelora-wellbeing-preview"

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None

def require(ok, message):
    if not ok:
        raise ValueError(message)

def valid_read_only_release_flag(flag):
    # This retrieval is strictly GET-only. Active launch flags are expected
    # after initial publication; never change them to run an isolated test.
    return flag is None or (isinstance(flag, dict) and flag.get("type") == "plain_text" and flag.get("value") in ("true", "false"))

def main():
    account = os.environ.get("CF_ACCOUNT") or os.environ.get("CF_ACCOUNT_VAR", "")
    pages = os.environ.get("PAGES_TOKEN", "")
    resources = os.environ.get("RESOURCE_TOKEN", "")
    require(re.fullmatch(r"[0-9a-fA-F]{32}", account) and pages and resources, "Missing existing credentials")
    base = "https://api.cloudflare.com/client/v4/accounts/" + account
    opener = urllib.request.build_opener(NoRedirect())
    def get(path, token, limit=4_000_000):
        req = urllib.request.Request(base+path, headers={"Authorization":"Bearer "+token,"User-Agent":"KINDELORA-QA/1.0"})
        with opener.open(req, timeout=30) as response:
            raw = response.read(limit+1)
        require(len(raw)<=limit, "Read limit exceeded")
        return raw
    def result(path, token):
        body=json.loads(get(path,token))
        require(body.get("success") is True and body.get("result") is not None,"Unsuccessful API read")
        return body["result"]
    config=result("/pages/projects/kindelora",pages)["deployment_configs"]
    production,preview=config["production"],config["preview"]
    for name,expected in [("production","kindelora-wellbeing-production"),("preview",BUCKET)]:
        env=config[name]
        require((env.get("r2_buckets") or {}).get("WELLBEING_PRIVATE",{}).get("name")==expected,"Unexpected bucket binding")
        flag=(env.get("env_vars") or {}).get("KINDELORA_WELLBEING_RELEASE_APPROVED")
        require(valid_read_only_release_flag(flag),"Unexpected release flag representation")
    pd=(production.get("d1_databases") or {}).get("DB",{}).get("id")
    sd=(preview.get("d1_databases") or {}).get("DB",{}).get("id")
    require(pd and sd and pd!=sd,"Database isolation failed")
    path="/r2/buckets/"+BUCKET
    b=result(path,resources)
    require(b.get("name")==BUCKET and b.get("storage_class")=="Standard","Unexpected bucket")
    require(result(path+"/domains/managed",resources).get("enabled") is False and result(path+"/domains/custom",resources).get("domains")==[],"Private bucket verification failed")
    root=pathlib.Path(os.environ["RUNNER_TEMP"])/"wellbeing-exact-drafts"
    root.mkdir(mode=0o700,exist_ok=False)
    selected={sid:("seren",digest) for sid,digest in DRAFTS.items()}
    if os.environ.get("WELLBEING_ALL_SIX")=="true":
        selected.update(ADDITIONAL)
    for sid,(family,digest) in selected.items():
        raw=get(path+"/objects/drafts/"+family+"/2026-12-03/"+sid+"/"+digest+".mp3",resources,8_000_000)
        require(hashlib.sha256(raw).hexdigest()==digest,"Draft SHA256 mismatch")
        (root/(sid+".mp3")).write_bytes(raw)
        print("PASS:",sid,"exact private draft SHA256")
    require(result("/pages/projects/kindelora",pages)["deployment_configs"]==config,"Configuration changed during audit")
    print("PASS: read-only private draft recovery; no storage, configuration or database writes")

if __name__=="__main__":
    try:
        main()
    except urllib.error.HTTPError as exc:
        sys.exit("BLOCKED: HTTP "+str(exc.code))
    except ValueError as exc:
        sys.exit("BLOCKED: "+str(exc))
    except Exception:
        sys.exit("BLOCKED: unexpected read-only draft audit failure")
