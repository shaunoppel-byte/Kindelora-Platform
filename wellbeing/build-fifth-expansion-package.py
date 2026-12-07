"""Build the exact fifth expansion package offline from verified public source. No deployment."""
import importlib
import json
import pathlib
import subprocess
import sys
import hashlib
ROOT=pathlib.Path(__file__).resolve().parent
def require(ok,msg):
    if not ok: raise ValueError(msg)
def prepare(work):
    review=json.loads((ROOT/"fifth-expansion-source-review.json").read_text())
    require(review["qaRun"]==47858534172 and review["id"]=="soundscapes-09","Unexpected reviewed recording")
    require(review["baseline"]=={"count":13,"sha256":"6f5ff6aa8af6fc2befe7a9d66c1e0a1d0ac0b8dec3517ac76e2cadcb9fc5d9de","releaseRun":47641515673},"Unexpected baseline")
    require(review["source"]=="https://commons.wikimedia.org/wiki/File:Waves.ogg" and review["creator"]=="Dsw4","Source identity changed")
    work.mkdir(exist_ok=False)
    qa=importlib.import_module("prepare-lake-waves-qa")
    qa.main(work/"source")
    evidence=json.loads((work/"source/evidence.json").read_text())
    orig=evidence["source"];mp3=evidence["derivative"]
    require(orig["sha256"]==review["originalSha256"] and orig["license"]=="Public domain" and orig["fullDecodeVerified"] and orig["sourceMetadataVerified"],"Source rights/integrity changed")
    require(mp3["sha256"]==review["derivativeSha256"] and mp3["bytes"]==review["derivativeBytes"] and abs(mp3["duration"]-review["duration"])<0.000001 and mp3["fullDecodeVerified"],"Exact derivative changed")
    incoming=work/"input";incoming.mkdir()
    audio=(work/"source/lake-waves.mp3").read_bytes()
    require(hashlib.sha256(audio).hexdigest()==review["derivativeSha256"],"Audio changed")
    (incoming/(review["id"]+".mp3")).write_bytes(audio)
    manifest=[{"id":review["id"],"title":review["title"],"duration":round(review["duration"]),"mode":"recorded","cues":[],"creator":review["creator"],"attribution":"Dsw4; Waves.ogg, Lake Ontario (2008); worldwide public domain. MP3 format conversion. "+review["source"],"source":review["source"],"rightsEvidence":review["rightsEvidence"],"reviewer":"KINDELORA delegated source review (2026-12-07)","sha256":review["derivativeSha256"],"approved":True,"commercialRightsVerified":True,"acceptanceMethod":"established-source","sourceAcceptance":{"directive":"FOUNDER-2026-12-03","publicationUrl":review["source"],"publisher":"Wikimedia Commons (creator-uploaded original)","establishedUseEvidence":"Published 4 December 2008; source page lists use on two other Wikimedia projects. Exact technical and protected playback verified in 47858534172.","suitabilityEvidence":review["sourceReview"],"reputableSourceVerified":True,"exactRecordingVerified":True,"technicalPlaybackVerified":True,"noCreativeAudioChanges":True,"verifiedSha256":review["derivativeSha256"]}}]
    (incoming/"release.json").write_text(json.dumps(manifest,indent=2))
    subprocess.run(["node","wellbeing/prepare-release.mjs",str(incoming),str(work/"package")],check=True,timeout=240)
    subprocess.run(["node","wellbeing/audit-upload-plan.mjs",str(work/"package")],check=True,timeout=120)
    print("PASS: exact one-recording private package prepared and audited; no production writes, catalogue not published")
if __name__=="__main__": prepare(pathlib.Path(sys.argv[1]))
