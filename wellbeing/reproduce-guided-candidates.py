"""Reproduce the six exact acquired guided MP3s for isolated player QA."""
import importlib
import json
import pathlib
import sys
qa=importlib.import_module("qa-batch03-guided")
metta=importlib.import_module("qa-batch05")
def require(ok,msg):
    if not ok: raise ValueError(msg)
def verify_pin(result,pin):
    for k in ("candidate","sourceSha256","sourceBytes","duration","silenceEvents","fullDecodeVerified"):
        require(result.get(k)==pin[k],"Exact acquired master changed: "+k)
    require(result["approved"] is False and result["commercialRightsVerified"] is False and pin["approved"] is False and pin["commercialRightsVerified"] is False,"No approval permitted")
def main(root):
    root.mkdir(exist_ok=False)
    recovery=json.loads((qa.ROOT/"guided-acquisition-recovery.json").read_text())
    rows=json.loads((qa.ROOT/"expansion-batch-03.json").read_text())["guided"]+recovery["additional"]
    pins=json.loads((qa.ROOT/"guided-acquisition-technical-evidence.json").read_text())
    require(pins["workflowRun"]==47630659163 and len(pins["recordings"])==6,"Unexpected acquisition evidence")
    feed,profile=qa.publisher_feed()
    for pin in pins["recordings"]:
        if pin["candidate"]=="metta":
            result=metta.guided(root)
        else:
            row=next(r for r in rows if r["candidate"]==pin["candidate"])
            require(row["category"]==pin["category"] and row["title"]==pin["title"],"Source metadata mismatch")
            row["expectedDuration"]=round(pin["duration"])
            result=qa.guided_qa(row,feed,root,profile)
        verify_pin(result,pin)
        print("PASS:",pin["candidate"],"exact acquired original and full decode; not approved")
if __name__=="__main__": main(pathlib.Path(sys.argv[1]))
