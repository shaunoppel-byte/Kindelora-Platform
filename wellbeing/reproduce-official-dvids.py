"""Reproduce the seven exact public publisher files and inspect objective sound metrics."""
import importlib
import json
import pathlib
import re
import sys
from bs4 import BeautifulSoup
qa=importlib.import_module("qa-official-dvids")
pincheck=importlib.import_module("reproduce-guided-candidates")
def verify(result,pin):
    pincheck.verify_pin(result,pin)
    for k in ("independentPublisherFilenameVerified","individualPublicDomainDeclarationVerified","publisherFilenameMatched"):
        qa.require(result.get(k) is True,"Missing publisher evidence: "+k)
    qa.require(pin["browserPlaybackVerified"] is False,"Unexpected prior browser approval")
def metrics(path):
    # Analyze exact source bytes; never normalize, re-encode or trim.
    stats=qa.qa.run(["ffmpeg","-hide_banner","-nostats","-i",str(path),"-map","0:a:0","-af","ebur128=peak=true","-f","null","-"]).stderr
    summary=stats.rsplit("Summary:",1)[-1]
    qa.require("Integrated loudness:" in summary and "True peak:" in summary,"Loudness report unavailable")
    silence=qa.qa.run(["ffmpeg","-hide_banner","-nostats","-i",str(path),"-map","0:a:0","-af","silencedetect=n=-50dB:d=3,astats=metadata=0:reset=0","-f","null","-"]).stderr
    durations=[float(x) for x in re.findall(r"silence_duration:\s*([0-9.]+)",silence)]
    overall=silence.rsplit("Overall",1)[-1]
    measured=[line.strip() for line in overall.splitlines() if any(k in line for k in ("Peak level dB:","Peak count:","Number of samples:","Number of NaNs:","Number of Infs:"))]
    qa.require(any("Peak level dB:" in line for line in measured),"Peak report unavailable")
    return {"loudnessSummary":summary.strip(),"longestDetectedQuietSeconds":max(durations,default=0),"totalDetectedQuietSeconds":round(sum(durations),3),"overallSampleMetrics":measured,"subjectiveListeningScore":None,"qualityApproved":False}
def main(root):
    root.mkdir(exist_ok=False)
    reg=json.loads((qa.ROOT/"official-dvids-candidates.json").read_text())
    evidence=json.loads((qa.ROOT/"official-dvids-technical-evidence.json").read_text())
    pins=evidence["recordings"]
    qa.require(evidence["workflowRun"]==47639740063 and len(pins)==len(reg["recordings"])==7 and len({p["candidate"] for p in pins})==7,"Unexpected acquisition evidence")
    series,_=qa.fetch(qa.SERIES,4*1024*1024)
    words=" ".join(BeautifulSoup(series,"html.parser").stripped_strings)
    qa.require("Military Meditation Coach" in words and "Defense Health Agency" in words,"Official series unavailable")
    raw,_=qa.fetch(qa.LOOKUP,2*1024*1024)
    url=qa.feed_url(json.loads(raw))
    feed,_=qa.fetch(url,4*1024*1024,exact_final=True)
    for pin in pins:
        row=next(r for r in reg["recordings"] if r["candidate"]==pin["candidate"])
        qa.require(all(row[k]==pin[k] for k in ("title","category","source")),"Source metadata mismatch")
        if row["filename"]: qa.require(row["filename"]==pin["filename"],"Pinned filename drift")
        row["filename"]=pin["filename"]
        result=qa.acquire(row,feed,root,url)
        verify(result,pin)
        path=root/(pin["candidate"]+".mp3")
        report=metrics(path)
        qa.require(qa.hashlib.sha256(path.read_bytes()).hexdigest()==pin["sourceSha256"],"Original bytes changed")
        print(json.dumps({"candidate":pin["candidate"],"exactOriginalVerified":True,"metrics":report,"approved":False,"commercialRightsVerified":False},indent=2),flush=True)
        print("PASS:",pin["candidate"],"exact publisher original and objective metrics; no subjective approval",flush=True)
if __name__=="__main__": main(pathlib.Path(sys.argv[1]))
