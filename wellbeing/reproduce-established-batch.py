"""Reproduce the exact previously verified MP3s for local browser QA only."""
import importlib
import json
import pathlib
import sys
qa=importlib.import_module("qa-established-candidates")
def prepare(root):
    root.mkdir(exist_ok=False)
    entries=json.loads((qa.ROOT/"established-candidates-batch-01.json").read_text())
    evidence=json.loads((qa.ROOT/"established-batch-01-technical-evidence.json").read_text())
    pins={e["candidate"]:e for e in evidence["recordings"]}
    if len(entries)!=2 or set(pins)!={e["candidate"] for e in entries}:
        raise ValueError("Unexpected batch")
    for entry in entries:
        actual=qa.check(entry,root)
        pin=pins[entry["candidate"]]
        for field in ("sourceSha256","mp3Sha256","sourceBytes","mp3Bytes","duration","fullDecodeVerified"):
            if actual[field]!=pin[field]: raise ValueError("Reproduction mismatch: "+field)
        if pin["approved"] is not False or pin["deploymentVerified"] is not False:
            raise ValueError("Unexpected approval state")
        print("PASS:",entry["candidate"],"exact source and conversion SHA256")
if __name__=="__main__":
    prepare(pathlib.Path(sys.argv[1]))
