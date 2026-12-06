"""Recover seven public guided candidates; no approval or publication."""
import importlib
import json
import pathlib
import tempfile
qa=importlib.import_module("qa-batch03-guided")
metta=importlib.import_module("qa-batch05")
def diagnostic(exc):
    # Only known constant validation messages are safe to print; no signed URLs.
    allowed={"Publisher podcast identity mismatch","Publisher author not confirmed","Exact episode missing or ambiguous in public feed","Missing or ambiguous enclosure","Unsupported public audio enclosure","Publisher source declaration unavailable","Published duration mismatch","Unsupported original audio","Not a public audio response","Exact podcast directory identity not confirmed","Official podcast profile identity missing","Publisher identity missing","Exact published original not linked","Exact licence declaration absent"}
    return str(exc) if isinstance(exc,ValueError) and str(exc) in allowed else type(exc).__name__
def main():
    reg=json.loads((qa.ROOT/"guided-acquisition-recovery.json").read_text())
    rows=json.loads((qa.ROOT/"expansion-batch-03.json").read_text())["guided"]+reg["additional"]
    if len(rows)!=7 or len({r["candidate"] for r in rows})!=7 or any(r["approved"] is not False for r in rows): raise ValueError("Unexpected register")
    for row in rows:
        if row["candidate"] in reg["durationPins"]: row["expectedDuration"]=reg["durationPins"][row["candidate"]]
    report=[]
    with tempfile.TemporaryDirectory(prefix="wellbeing-guided-recovery-") as directory:
        root=pathlib.Path(directory)
        try:
            feed,profile=qa.publisher_feed()
        except Exception as exc:
            feed=None;profile=False
            print("Feed unavailable:",diagnostic(exc))
        for row in rows:
            try:
                if feed is None: raise ValueError("Official public podcast feed unavailable")
                report.append(qa.guided_qa(row,feed,root,profile))
            except Exception as exc:
                report.append({"candidate":row["candidate"],"blockedReason":diagnostic(exc),"approved":False,"deploymentVerified":False})
        try:
            report.append(metta.guided(root))
        except Exception as exc:
            report.append({"candidate":"metta","blockedReason":diagnostic(exc),"approved":False,"deploymentVerified":False})
    print(json.dumps({"recordings":report,"successfulDownloads":sum(r.get("fullDecodeVerified") is True for r in report),"approved":False,"deploymentVerified":False},indent=2))
    if not any(r.get("fullDecodeVerified") for r in report): raise SystemExit("No successful guided acquisitions; review diagnostics")
if __name__=="__main__": main()
