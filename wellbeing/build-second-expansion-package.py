"""Reproduce the next source-reviewed NPS master and audit offline release package."""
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
    reg=json.loads((ROOT/"expansion-batch-03.json").read_text())
    row=reg["selected"][0]
    require(len(reg["selected"])==1 and row["id"]=="soundscapes-05" and row["candidate"]=="moraine-evening","Unexpected release selection")
    require(reg["liveBaseline"]=={"count":9,"sha256":"039b525cd2b3ef0c62d6485ac79996432a39f77997b1fd76b47124f2fae5031c","releaseRun":47619284965},"Unexpected live release baseline")
    source=next(r for r in json.loads((ROOT/"nps-candidates-batch-02.json").read_text()) if r["candidate"]==row["candidate"])
    pin=next(r for r in json.loads((ROOT/"nps-batch-02-technical-evidence.json").read_text())["recordings"] if r["candidate"]==row["candidate"])
    work.mkdir(exist_ok=False)
    incoming=work/"input";incoming.mkdir()
    result=qa.qa(source,work)
    for k in ("download","sourceSha256","sourceBytes","duration","codec","fullDecodeVerified","durationEligible"):
        require(result[k]==pin[k],"Exact source changed: "+k)
    require(source["source"]==row["source"] and source["licenseEvidence"]==row["rightsEvidence"] and source["creator"]==row["creator"],"Source review mismatch")
    (work/(row["candidate"]+".source")).rename(incoming/(row["id"]+".mp3"))
    evidence={"id":row["id"],"title":row["title"],"duration":round(pin["duration"]),"mode":"recorded","cues":[],"creator":row["creator"],"attribution":row["creator"]+"; "+source["title"]+"; public domain. "+row["source"],"source":row["source"],"rightsEvidence":row["rightsEvidence"],"reviewer":"KINDELORA delegated source review (2026-12-06)","sha256":pin["sourceSha256"],"approved":True,"commercialRightsVerified":True,"acceptanceMethod":"established-source","sourceAcceptance":{"directive":"FOUNDER-2026-12-03","publicationUrl":row["source"],"publisher":"US National Park Service, Rocky Mountain National Park","establishedUseEvidence":"Published 2016 field recording in NPS public listening library, previously exact live-loopback browser QA run 47573666499.","suitabilityEvidence":row["suitabilityEvidence"],"reputableSourceVerified":True,"exactRecordingVerified":True,"technicalPlaybackVerified":True,"noCreativeAudioChanges":True,"verifiedSha256":pin["sourceSha256"]}}
    (incoming/"release.json").write_text(json.dumps([evidence],indent=2))
    subprocess.run(["node","wellbeing/prepare-release.mjs",str(incoming),str(work/"package")],check=True,timeout=180)
    subprocess.run(["node","wellbeing/audit-upload-plan.mjs",str(work/"package")],check=True,timeout=90)
    print("PASS: exact Moraine Park original release package audited; no production writes")
if __name__=="__main__": prepare(pathlib.Path(sys.argv[1]))
