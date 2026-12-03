"""Bounded transfer of the verified primary nature recording into private Preview drafts."""
import hashlib
import json
import pathlib
import subprocess
import sys
import urllib.error

from importlib import import_module
transfer = import_module("transfer-private-draft")
ID = "soundscapes-01"
SHA = "acb01230839cf3b452a13ac746fd684b2acb8b3ab05e753d300fdcf42f8f0525"

def prepare(root):
    root=pathlib.Path(root)
    manifest=json.loads((root/"release.json").read_text())
    rows=[r for r in manifest if r.get("id")==ID]
    transfer.require(len(rows)==1,"Expected exactly one pinned nature candidate")
    row=rows[0]
    transfer.require(row.get("sha256")==SHA and row.get("approved") is False and row.get("commercialRightsVerified") is False,"Unexpected candidate evidence")
    source=root/(ID+".mp3")
    transfer.require(source.is_file() and not source.is_symlink(),"Candidate file missing")
    transfer.require(source.stat().st_size==6_889_473,"Candidate size mismatch")
    raw=source.read_bytes()
    transfer.require(hashlib.sha256(raw).hexdigest()==SHA,"Candidate checksum mismatch")
    probe=json.loads(subprocess.check_output(["ffprobe","-v","error","-show_entries","format=duration:stream=codec_name,codec_type","-of","json",str(source)],timeout=30))
    transfer.require(len(probe["streams"])==1 and probe["streams"][0]["codec_name"]=="mp3" and probe["streams"][0]["codec_type"]=="audio" and abs(float(probe["format"]["duration"])-287.033469)<0.5,"Unexpected nature audio format or duration")
    subprocess.run(["ffmpeg","-v","error","-xerror","-i",str(source),"-f","null","-"],check=True,timeout=120)
    print("PASS: pinned nature candidate, exact checksum and full audio decode; editorial acceptance outstanding")
    return [(ID,raw,SHA)]

if __name__=="__main__":
    try:
        transfer.transfer(prepare("nature-draft"),prefix="drafts/nature/2026-12-03/")
    except urllib.error.HTTPError as exc:
        sys.exit("BLOCKED: Cloudflare HTTP "+str(exc.code))
    except ValueError as exc:
        sys.exit("BLOCKED: "+str(exc))
    except Exception:
        sys.exit("BLOCKED: nature draft verification or transfer failed")
