"""Exact next content release plan, shared by Preview and production checks."""
import json
import pathlib
import subprocess
import os
from additive_catalogue_transport import catalogue,require,sha,assert_additive
BASELINE="039b525cd2b3ef0c62d6485ac79996432a39f77997b1fd76b47124f2fae5031c"
IDS=("soundscapes-05",)
CONFIRM="SECOND_EXPANSION_CONTENT_RELEASE_FREE_HEADROOM_VERIFIED_INSTALLED_APP_QA_DEFERRED"
ROOT=pathlib.Path(__file__).resolve().parent
def load_package(root=None):
    if root is None: root=pathlib.Path(os.environ["RUNNER_TEMP"])/"second-expansion"/"package"
    subprocess.run(["node","wellbeing/audit-upload-plan.mjs",str(root)],check=True,timeout=120)
    review=json.loads((ROOT/"expansion-batch-03.json").read_text())
    require(review["liveBaseline"]=={"count":9,"sha256":BASELINE,"releaseRun":47619284965},"Unexpected baseline register")
    choice=review["selected"][0]
    pin=next(p for p in json.loads((ROOT/"nps-batch-02-technical-evidence.json").read_text())["recordings"] if p["candidate"]=="moraine-evening")
    rows=catalogue((root/"catalogue.json").read_bytes())["sessions"]
    require(len(rows)==1 and choice["candidate"]=="moraine-evening" and rows[0]["id"]==choice["id"]==IDS[0] and rows[0]["title"]==choice["title"] and rows[0]["duration"]==round(pin["duration"]),"Unexpected package identity")
    sid=IDS[0]
    audio=(root/"audio"/(sid+".mp3")).read_bytes()
    detail=(root/"sessions"/(sid+".json")).read_bytes()
    require(len(audio)==pin["sourceBytes"] and sha(audio)==pin["sourceSha256"] and len(audio)+len(detail)<=8_000_000,"Exact original or storage reserve mismatch")
    require(all(json.loads(detail).get(k)==rows[0][k] for k in ("id","title","duration","approved")),"Session mismatch")
    return rows,{"approved/audio/"+sid+".mp3":(audio,"audio/mpeg",{"approved":"true","commercialrightsverified":"true"}),"approved/sessions/"+sid+".json":(detail,"application/json",{})}
def proposed(raw,rows):
    require(sha(raw)==BASELINE and len(catalogue(raw)["sessions"])==9,"Unexpected live baseline")
    require(tuple(r["id"] for r in rows)==IDS,"Unexpected release IDs")
    data=catalogue(raw)
    data["sessions"]+=rows
    result=json.dumps(data,separators=(",",":"),ensure_ascii=False).encode()
    assert_additive(raw,result)
    return result
