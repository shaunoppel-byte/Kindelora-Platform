"""Build the first exact established-source release package, offline publication only."""
import hashlib
import json
import pathlib
import shutil
import subprocess
import sys
ROOT=pathlib.Path(__file__).resolve().parent
def read(name): return json.loads((ROOT/name).read_text())
def require(ok,msg):
    if not ok: raise ValueError(msg)
def prepare(source,work):
    review=read("first-expansion-source-review.json")
    pins={p["candidate"]:p for p in read("nps-batch-02-technical-evidence.json")["recordings"]}
    rows={r["candidate"]:r for r in read("nps-candidates-batch-02.json")}
    require(review["browserRun"]==47573666499 and review["acquisitionRun"]==47571506003 and review["inventoryRun"]==47570809785,"Unexpected review evidence")
    require([(r["id"],r["candidate"]) for r in review["selected"]]==[("soundscapes-02","black-canyon-stream"),("soundscapes-03","big-meadows-dawn"),("soundscapes-04","sun-valley-dawn")],"Unexpected first expansion selection")
    require(not work.exists(),"Output already exists")
    work.mkdir()
    incoming=work/"input";incoming.mkdir()
    evidence=[]
    for choice in review["selected"]:
        p=pins[choice["candidate"]];r=rows[choice["candidate"]]
        require(p["fullDecodeVerified"] is True and p["durationEligible"] is True and p["codec"]=="mp3" and p["approved"] is False,"Unverified source pin")
        path=source/(choice["candidate"]+".mp3")
        require(path.is_file() and not path.is_symlink() and path.stat().st_size==p["sourceBytes"],"Source size mismatch")
        sha=hashlib.sha256(path.read_bytes()).hexdigest()
        require(sha==p["sourceSha256"],"Source checksum mismatch")
        require(r["source"]==review["publicationUrl"] and r["licenseEvidence"]==review["rightsEvidence"],"Source review mismatch")
        shutil.copyfile(path,incoming/(choice["id"]+".mp3"))
        evidence.append({"id":choice["id"],"title":choice["title"],"duration":round(p["duration"]),"mode":"recorded","cues":[],"creator":r["creator"],"attribution":r["creator"]+"; "+r["title"]+"; National Park Service public domain. "+r["source"],"source":r["source"],"rightsEvidence":review["rightsEvidence"],"reviewer":review["reviewer"],"sha256":sha,"approved":True,"commercialRightsVerified":True,"acceptanceMethod":"established-source","sourceAcceptance":{"directive":"FOUNDER-2026-12-03","publicationUrl":review["publicationUrl"],"publisher":review["publisher"],"establishedUseEvidence":review["establishedUseEvidence"],"suitabilityEvidence":choice["suitabilityEvidence"],"reputableSourceVerified":True,"exactRecordingVerified":True,"technicalPlaybackVerified":True,"noCreativeAudioChanges":True,"verifiedSha256":sha}})
    (incoming/"release.json").write_text(json.dumps(evidence,indent=2))
    package=work/"package"
    subprocess.run(["node","wellbeing/prepare-release.mjs",str(incoming),str(package)],check=True,timeout=300)
    subprocess.run(["node","wellbeing/audit-upload-plan.mjs",str(package)],check=True,timeout=90)
    print("PASS: three exact original source-accepted masters packaged and audited; no production writes or publication")
if __name__=="__main__": prepare(pathlib.Path(sys.argv[1]),pathlib.Path(sys.argv[2]))
