"""Fourth expansion exact one-master release plan."""
import json
import pathlib
import subprocess
import os
from additive_catalogue_transport import catalogue,require,sha,assert_additive
BASELINE="4cc89e3bd9d02170e3169db2d97805e114a2c48f47bbed1aab06620f1002e1f5"
IDS=("soundscapes-08",)
CONFIRM="FOURTH_EXPANSION_CONTENT_RELEASE_FREE_HEADROOM_VERIFIED_INSTALLED_APP_QA_DEFERRED"
ROOT=pathlib.Path(__file__).resolve().parent
def load_package(root=None):
    if root is None: root=pathlib.Path(os.environ["RUNNER_TEMP"])/"fourth-expansion"/"package"
    subprocess.run(["node","wellbeing/audit-upload-plan.mjs",str(root)],check=True,timeout=120)
    review=json.loads((ROOT/"fourth-expansion-source-review.json").read_text())
    require(review["baseline"]=={"count":12,"sha256":BASELINE,"releaseRun":47628028489},"Unexpected baseline register")
    pins={p["candidate"]:p for p in json.loads((ROOT/"batch-03-technical-evidence.json").read_text())["recordings"]}
    rows=catalogue((root/"catalogue.json").read_bytes())["sessions"]
    require(tuple(r["id"] for r in rows)==IDS and [(r["id"],r["candidate"]) for r in review["selected"]]==list(zip(IDS,("moraine-wetland-dawn",))),"Unexpected package identity")
    items={}
    for choice,row in zip(review["selected"],rows):
        pin=pins[choice["candidate"]];sid=row["id"]
        require(row["title"]==choice["title"] and row["duration"]==round(pin["duration"]),"Unexpected metadata")
        audio=(root/"audio"/(sid+".mp3")).read_bytes()
        detail=(root/"sessions"/(sid+".json")).read_bytes()
        require(len(audio)==pin["sourceBytes"] and sha(audio)==pin["sourceSha256"],"Exact original mismatch")
        require(all(json.loads(detail).get(k)==row[k] for k in ("id","title","duration","approved")),"Session mismatch")
        items["approved/audio/"+sid+".mp3"]=(audio,"audio/mpeg",{"approved":"true","commercialrightsverified":"true"})
        items["approved/sessions/"+sid+".json"]=(detail,"application/json",{})
    require(sum(len(x[0]) for x in items.values())<=20_000_000,"Storage reserve exceeded")
    return rows,items
def proposed(raw,rows):
    require(sha(raw)==BASELINE and len(catalogue(raw)["sessions"])==12,"Unexpected live baseline")
    require(tuple(r["id"] for r in rows)==IDS,"Unexpected release IDs")
    data=catalogue(raw)
    data["sessions"]+=rows
    result=json.dumps(data,separators=(",",":"),ensure_ascii=False).encode()
    assert_additive(raw,result)
    return result
