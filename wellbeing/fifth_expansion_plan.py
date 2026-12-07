"""Fifth expansion exact one-master additive release plan."""
import json
import pathlib
import subprocess
import os
from additive_catalogue_transport import catalogue,require,sha,assert_additive
BASELINE="6f5ff6aa8af6fc2befe7a9d66c1e0a1d0ac0b8dec3517ac76e2cadcb9fc5d9de"
IDS=("soundscapes-09",)
CONFIRM="FIFTH_EXPANSION_CONTENT_RELEASE_FREE_HEADROOM_VERIFIED_INSTALLED_APP_QA_DEFERRED"
ROOT=pathlib.Path(__file__).resolve().parent
def load_package(root=None):
    if root is None: root=pathlib.Path(os.environ["RUNNER_TEMP"])/"fifth-expansion"/"package"
    subprocess.run(["node","wellbeing/audit-upload-plan.mjs",str(root)],check=True,timeout=120)
    review=json.loads((ROOT/"fifth-expansion-source-review.json").read_text())
    require(review["baseline"]=={"count":13,"sha256":BASELINE,"releaseRun":47641515673},"Unexpected baseline register")
    require(review["id"]==IDS[0] and review["qaRun"]==47858534172 and review["derivativeSha256"]=="d52351a28e95e72ad2ac74ad80025c6f60130f9f08316e126e890df42287816a" and review["derivativeBytes"]==11482427 and review["duration"]==287.033469,"Unexpected reviewed master")
    rows=catalogue((root/"catalogue.json").read_bytes())["sessions"]
    require(tuple(r["id"] for r in rows)==IDS,"Unexpected package identity")
    items={}
    row=rows[0];sid=row["id"]
    require(row["title"]=="Gentle Waves at Lake Ontario" and row["duration"]==287,"Unexpected metadata")
    audio=(root/"audio"/(sid+".mp3")).read_bytes()
    detail=(root/"sessions"/(sid+".json")).read_bytes()
    require(len(audio)==11482427 and sha(audio)==review["derivativeSha256"],"Exact derivative mismatch")
    require(all(json.loads(detail).get(k)==row[k] for k in ("id","title","duration","approved")),"Session mismatch")
    items["approved/audio/"+sid+".mp3"]=(audio,"audio/mpeg",{"approved":"true","commercialrightsverified":"true"})
    items["approved/sessions/"+sid+".json"]=(detail,"application/json",{})
    require(sum(len(x[0]) for x in items.values())<=12_000_000,"Storage reserve exceeded")
    return rows,items
def proposed(raw,rows):
    require(sha(raw)==BASELINE and len(catalogue(raw)["sessions"])==13,"Unexpected live baseline")
    require(tuple(r["id"] for r in rows)==IDS,"Unexpected release IDs")
    data=catalogue(raw)
    data["sessions"]+=rows
    result=json.dumps(data,separators=(",",":"),ensure_ascii=False).encode()
    assert_additive(raw,result)
    return result
