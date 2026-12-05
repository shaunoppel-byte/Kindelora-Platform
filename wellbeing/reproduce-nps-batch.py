"""Reproduce exact original NPS MP3 files for private loopback browser QA."""
import hashlib
import importlib
import json
import pathlib
import sys
qa=importlib.import_module("qa-nps-candidates")
def prepare(root):
    root.mkdir(exist_ok=False)
    rows=json.loads((qa.ROOT/"nps-candidates-batch-02.json").read_text())
    pins=json.loads((qa.ROOT/"nps-batch-02-technical-evidence.json").read_text())["recordings"]
    if len(pins)!=8 or set(r["candidate"] for r in rows)!=set(p["candidate"] for p in pins): raise ValueError("Unexpected NPS register")
    for p in pins:
        if p["approved"] is not False or p["deploymentVerified"] is not False or p["fullDecodeVerified"] is not True: raise ValueError("Unexpected evidence")
        if not p["durationEligible"]: continue
        row=next(r for r in rows if r["candidate"]==p["candidate"])
        result=qa.qa(row,root)
        for key in ("download","sourceSha256","sourceBytes","duration","codec","fullDecodeVerified","durationEligible"):
            if result[key]!=p[key]: raise ValueError("Original NPS file differs: "+key)
        path=root/(p["candidate"]+".source")
        path.rename(root/(p["candidate"]+".mp3"))
        print("PASS:",p["candidate"],"exact original MP3 and full decode",p["sourceSha256"])
if __name__=="__main__": prepare(pathlib.Path(sys.argv[1]))
