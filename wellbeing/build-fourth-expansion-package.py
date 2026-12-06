"""Reproduce the one exact source-reviewed NPS master and audit release package."""
import importlib
import json
import pathlib
import subprocess
import sys
ROOT=pathlib.Path(__file__).resolve().parent
def require(ok,msg):
    if not ok: raise ValueError(msg)
def prepare(work):
    qa=importlib.import_module("qa-nps-candidates")
    reg=json.loads((ROOT/"fourth-expansion-source-review.json").read_text())
    require(reg["browserRun"]==47624977955 and reg["acquisitionRun"]==47620873945,"Unexpected source evidence")
    require([(r["id"],r["candidate"]) for r in reg["selected"]]==[("soundscapes-08","moraine-wetland-dawn")],"Unexpected selection")
    sources={r["candidate"]:r for r in json.loads((ROOT/"expansion-batch-03.json").read_text())["newNps"]}
    pins={r["candidate"]:r for r in json.loads((ROOT/"batch-03-technical-evidence.json").read_text())["recordings"]}
    work.mkdir(exist_ok=False)
    incoming=work/"input";incoming.mkdir()
    evidence=[]
    rights,_,_=qa.fetch(reg["sourceRights"],4*1024*1024)
    from bs4 import BeautifulSoup
    text=" ".join(BeautifulSoup(rights,"html.parser").stripped_strings).lower()
    require("public domain" in text and "used without limitation" in text and "national park service" in text,"Explicit reuse statement missing")
    for choice in reg["selected"]:
        source=sources[choice["candidate"]];pin=pins[choice["candidate"]]
        result=qa.qa(source,work)
        for k in ("download","sourceSha256","sourceBytes","duration","codec","fullDecodeVerified","durationEligible"):
            require(result[k]==pin[k],"Exact source changed: "+k)
        (work/(choice["candidate"]+".source")).rename(incoming/(choice["id"]+".mp3"))
        evidence.append({"id":choice["id"],"title":choice["title"],"duration":round(pin["duration"]),"mode":"recorded","cues":[],"creator":source["creator"],"attribution":source["creator"]+"; "+source["title"]+"; NPS public domain. "+source["source"],"source":source["source"],"rightsEvidence":source["licenseEvidence"],"reviewer":"KINDELORA delegated source review (2026-12-06)","sha256":pin["sourceSha256"],"approved":True,"commercialRightsVerified":True,"acceptanceMethod":"established-source","sourceAcceptance":{"directive":"FOUNDER-2026-12-03","publicationUrl":source["source"],"publisher":"US National Park Service, Rocky Mountain National Park","establishedUseEvidence":"Published 2016 original in NPS public listening library. Exact acquisition 47620873945 and loopback desktop/mobile viewport playback 47624977955.","suitabilityEvidence":choice["suitabilityEvidence"],"reputableSourceVerified":True,"exactRecordingVerified":True,"technicalPlaybackVerified":True,"noCreativeAudioChanges":True,"verifiedSha256":pin["sourceSha256"]}})
    (incoming/"release.json").write_text(json.dumps(evidence,indent=2))
    subprocess.run(["node","wellbeing/prepare-release.mjs",str(incoming),str(work/"package")],check=True,timeout=240)
    subprocess.run(["node","wellbeing/audit-upload-plan.mjs",str(work/"package")],check=True,timeout=90)
    print("PASS: one exact original NPS release master packaged and audited; no production writes")
if __name__=="__main__": prepare(pathlib.Path(sys.argv[1]))
