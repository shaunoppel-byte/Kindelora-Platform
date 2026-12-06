"""Measure original, pinned breathing file, independently of any remux."""
import hashlib
import importlib
import json
import pathlib
import sys
cc0=importlib.import_module("qa-cc0-guided")
breath=importlib.import_module("qa-breath-expansion")
def main(root):
    root.mkdir(exist_ok=False)
    pin=json.loads((cc0.ROOT/"breath-expansion-next.json").read_text())["breath"]
    row=json.loads((cc0.ROOT/"cc0-guided-candidates.json").read_text())["candidate"]
    result=cc0.acquire(row,root)
    breath.verify_pin(result,pin)
    path=root/"yonten-breath.mp3"
    raw_hash=hashlib.sha256(path.read_bytes()).hexdigest()
    stats=cc0.qa.run(["ffmpeg","-hide_banner","-nostats","-i",str(path),"-map","0:a:0","-vn","-af","ebur128=peak=true","-f","null","-"]).stderr
    summary=stats.rsplit("Summary:",1)[-1]
    breath.require("Integrated loudness:" in summary and "True peak:" in summary,"Loudness report unavailable")
    breath.require(raw_hash==hashlib.sha256(path.read_bytes()).hexdigest()==pin["sourceSha256"],"Original changed")
    print(json.dumps({"candidate":row["candidate"],"sourceSha256":raw_hash,"duration":result["duration"],"originalPreserved":True,"loudnessSummary":summary.strip(),"approved":False,"commercialRightsVerified":False},indent=2))
if __name__=="__main__": main(pathlib.Path(sys.argv[1]))
