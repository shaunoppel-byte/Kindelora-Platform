"""Independent offline ASR comparison of the exact ephemeral candidate. No transcript output."""
import contextlib
import hashlib
import importlib
import json
import os
import pathlib
import sys
import re
import unicodedata
MODEL_SHA="25a8566e1d0c1e2231d1c762132cd20e0f96a85d16145c3a00adf5d1ac670ead"
MAX_WER=0.12
def sha(raw): return hashlib.sha256(raw).hexdigest()
def require(ok,msg):
    if not ok: raise ValueError(msg)
def tokens(value):
    value=unicodedata.normalize("NFKC",value).casefold().replace("’","'").replace("'","")
    return re.findall(r"[^\W_]+",value,flags=re.UNICODE)
def distance(ref,hyp):
    prev=list(range(len(hyp)+1))
    for i,a in enumerate(ref,1):
        row=[i]
        for j,b in enumerate(hyp,1):
            row.append(min(row[-1]+1,prev[j]+1,prev[j-1]+int(a!=b)))
        prev=row
    return prev[-1]
def compare(reference,hypothesis):
    ref,hyp=tokens(reference),tokens(hypothesis)
    require(20<=len(ref)<=3000 and 0<len(hyp)<=4000,"Transcript bounds")
    errors=distance(ref,hyp)
    return {"referenceWords":len(ref),"recognizedWords":len(hyp),"wordErrors":errors,"wordErrorRate":errors/len(ref),"passed":errors/len(ref)<=MAX_WER}
def main(mode):
    root=pathlib.Path(os.environ["RUNNER_TEMP"])
    modeldir=root/"monday-asr-model"
    import whisper
    import torch
    torch.set_num_threads(2)
    if mode=="model":
        modeldir.mkdir(mode=0o700,exist_ok=True)
        whisper.load_model("base.en",device="cpu",download_root=str(modeldir))
        require(sha((modeldir/"base.en.pt").read_bytes())==MODEL_SHA,"ASR model digest mismatch")
        return {"model":"base.en","modelSHA256":MODEL_SHA,"prepared":True}
    require(mode=="verify","Invalid mode")
    candidate=root/"monday-seren-private"
    source=(candidate/"edition.json").read_bytes()
    audio=(candidate/"candidate.mp3").read_bytes()
    e=json.loads((candidate/"candidate-evidence.json").read_text())
    require(e.get("sourceSHA256")==sha(source) and e.get("audioSHA256")==sha(audio),"Exact candidate mismatch")
    p=importlib.import_module("read-private-monday-edition").validate(source)
    modelpath=modeldir/"base.en.pt"
    require(sha(modelpath.read_bytes())==MODEL_SHA,"ASR checkpoint mismatch")
    model=whisper.load_model(str(modelpath),device="cpu")
    result=model.transcribe(str(candidate/"candidate.mp3"),language="en",task="transcribe",fp16=False,temperature=0,verbose=None,condition_on_previous_text=False)
    score=compare(" ".join(p),result["text"])
    evidence={**score,"sourceSHA256":sha(source),"audioSHA256":sha(audio),"model":"base.en","modelSHA256":MODEL_SHA,"threshold":MAX_WER,"automatedComparisonOnly":True,"listeningApproved":False,"published":False}
    with (candidate/"transcript-evidence.json").open("x") as f: json.dump(evidence,f,sort_keys=True)
    (candidate/"transcript-evidence.json").chmod(0o600)
    return evidence
if __name__=="__main__":
    try:
        # Never emit member text, ASR output or exception details to the public log.
        with open(os.devnull,"w") as sink, contextlib.redirect_stdout(sink),contextlib.redirect_stderr(sink):
            evidence=main(sys.argv[1])
        print("ASR EVIDENCE: "+json.dumps(evidence,sort_keys=True))
        if evidence.get("passed") is False: sys.exit("BLOCKED: independent automated transcript comparison outside threshold")
    except Exception: sys.exit("BLOCKED: independent transcript QA unavailable; no text emitted")
