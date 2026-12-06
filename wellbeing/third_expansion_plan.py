"""Third expansion exact two-master release plan."""
import json
import pathlib
import subprocess
import os
from additive_catalogue_transport import catalogue,require,sha,assert_additive
BASELINE="de8ed90d4755060f86cdcf9d508058f8667e0c9a8c61b502cb7362038fc78f57"
IDS=("soundscapes-06","soundscapes-07")
CONFIRM="THIRD_EXPANSION_CONTENT_RELEASE_FREE_HEADROOM_VERIFIED_INSTALLED_APP_QA_DEFERRED"
ROOT=pathlib.Path(__file__).resolve().parent
def load_package(root=None):
    if root is None: root=pathlib.Path(os.environ["RUNNER_TEMP"])/"third-expansion"/"package"
    subprocess.run(["node","wellbeing/audit-upload-plan.mjs",str(root)],check=True,timeout=120)
    review=json.loads((ROOT/"third-expansion-source-review.json").read_text())
    require(review["baseline"]=={"count":10,"sha256":BASELINE,"releaseRun":47622973371},"Unexpected baseline register")
    pins={p["candidate"]:p for p in json.loads((ROOT/"batch-03-technical-evidence.json").read_text())["recordings"]}
    rows=catalogue((root/"catalogue.json").read_bytes())["sessions"]
    require(tuple(r["id"] for r in rows)==IDS and [(r["id"],r["candidate"]) for r in review["selected"]]==list(zip(IDS,("medicine-bow-tundra","gem-lake-wind"))),"Unexpected package identity")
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
    require(sha(raw)==BASELINE and len(catalogue(raw)["sessions"])==10,"Unexpected live baseline")
    require(tuple(r["id"] for r in rows)==IDS,"Unexpected release IDs")
    data=catalogue(raw)
    data["sessions"]+=rows
    result=json.dumps(data,separators=(",",":"),ensure_ascii=False).encode()
    assert_additive(raw,result)
    return result
