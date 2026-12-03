"""Transfer a coherent, bounded batch of remaining-category drafts; never approved content."""
import hashlib, json, os, pathlib, sys, urllib.error
from importlib import import_module
transfer=import_module("transfer-private-draft")
nature=import_module("transfer-nature-draft")

def main():
    transfer.require(os.environ.get("CONFIRM")=="PRIVATE_DRAFT_ONLY_FREE_HEADROOM_VERIFIED","Confirmation missing")
    root=pathlib.Path(os.environ["RUNNER_TEMP"])/"combined-fallback-drafts"
    evidence=json.loads((root/"render-evidence.json").read_text())
    model=evidence["model"]
    transfer.require(model["repo"]=="hexgrad/Kokoro-82M" and model["approved"] is False and model["commercialRightsVerified"] is False,"Unexpected model evidence")
    ids=["meditate-01","daily-calm-01"]
    transfer.require(set(evidence["audio"])==set(ids),"Unexpected draft register")
    batch=[]
    for sid in ids:
        plan=json.loads((root/(sid+".json")).read_text())
        transfer.require(plan["id"]==sid and plan["duration"]==120 and plan["approved"] is False and plan["commercialRightsVerified"] is False,"Unexpected draft plan")
        path=root/(sid+".mp3")
        transfer.require(path.is_file() and not path.is_symlink(),"Draft missing")
        raw=path.read_bytes()
        digest=hashlib.sha256(raw).hexdigest()
        transfer.require(0<len(raw)<4_000_000 and digest==evidence["audio"][sid],"Render evidence mismatch")
        batch.append((sid,raw,digest))
    # Complete all local validation before the first remote write.
    selected=nature.prepare("nature-draft")
    transfer.require(sum(len(x[1]) for x in batch+selected)<10_000_000,"Combined draft batch exceeds limit")
    transfer.transfer(batch)
    transfer.transfer(selected,prefix="drafts/nature/2026-12-03/")
    print("PASS: remaining three-category private draft transfers verified. No production release.")

if __name__=="__main__":
    try:
        main()
    except urllib.error.HTTPError as exc:
        sys.exit("BLOCKED: Cloudflare HTTP "+str(exc.code))
    except ValueError as exc:
        sys.exit("BLOCKED: "+str(exc))
    except Exception:
        sys.exit("BLOCKED: combined draft transfer failed")
