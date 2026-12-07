"""Ephemeral CPU SEREN candidate; no upload, no private transcript in logs."""
import hashlib
import json
import os
import pathlib
import re
import subprocess
import sys
import contextlib
from importlib import import_module

REPO="hexgrad/Kokoro-82M"
FILES=["config.json","kokoro-v1_0.pth","voices/af_heart.pt","README.md"]
def require(ok,msg):
    if not ok: raise ValueError(msg)
def prepare_model():
    from huggingface_hub import hf_hub_download
    p=pathlib.Path(hf_hub_download(REPO,FILES[0]))
    rev=p.parent.name
    require(re.fullmatch(r"[a-f0-9]{40}",rev),"Unresolved model revision")
    pins={}
    for name in FILES:
        exact=pathlib.Path(hf_hub_download(REPO,name,revision=rev))
        default=pathlib.Path(hf_hub_download(REPO,name))
        pins[name]=hashlib.sha256(exact.read_bytes()).hexdigest()
        require(hashlib.sha256(default.read_bytes()).hexdigest()==pins[name],"Model changed")
        if name=="README.md":
            require(re.search(r"(?m)^license:\s*apache-2\.0\s*$",exact.read_text()),"Model license not verified")
    (pathlib.Path(os.environ["RUNNER_TEMP"])/"monday-model-evidence.json").write_text(json.dumps({"repo":REPO,"revision":rev,"files":pins,"modelCardLicense":"Apache-2.0"}))
def render():
    os.environ.update(HF_HUB_OFFLINE="1",TRANSFORMERS_OFFLINE="1",CUDA_VISIBLE_DEVICES="")
    from huggingface_hub import hf_hub_download
    from kokoro import KPipeline
    import numpy as np
    import soundfile as sf
    root=pathlib.Path(os.environ["RUNNER_TEMP"])/"monday-seren-private"
    evidence=json.loads((root.parent/"monday-model-evidence.json").read_text())
    for name,digest in evidence["files"].items():
        p=pathlib.Path(hf_hub_download(REPO,name,local_files_only=True))
        require(hashlib.sha256(p.read_bytes()).hexdigest()==digest,"Offline model pin mismatch")
    raw=(root/"edition.json").read_bytes()
    paragraphs=import_module("read-private-monday-edition").validate(raw)
    pipeline=KPipeline(lang_code="a",repo_id=REPO,device="cpu")
    clips=[]
    for paragraph in paragraphs:
        pieces=[np.asarray(audio,dtype=np.float32) for _,_,audio in pipeline(paragraph,voice="af_heart",speed=0.75)]
        require(pieces and all(x.ndim==1 and x.size and np.isfinite(x).all() for x in pieces),"Invalid synthesis")
        clip=np.concatenate(pieces)
        require(clip.size>=2400 and np.max(np.abs(clip))>0.001,"Silent synthesis")
        clips.extend([clip,np.zeros(14400,dtype=np.float32)])
    voice=np.concatenate(clips)
    require(30<=len(voice)/24000<=900,"Duration outside narration bounds")
    wav=root/"candidate.wav";mp3=root/"candidate.mp3"
    sf.write(wav,voice,24000,subtype="PCM_16")
    subprocess.run(["ffmpeg","-v","error","-i",str(wav),"-af","loudnorm=I=-19:TP=-2:LRA=7","-ar","24000","-ac","1","-c:a","libmp3lame","-b:a","96k",str(mp3)],check=True,timeout=120,capture_output=True)
    subprocess.run(["ffmpeg","-v","error","-xerror","-i",str(mp3),"-f","null","-"],check=True,timeout=120,capture_output=True)
    probe=json.loads(subprocess.check_output(["ffprobe","-v","error","-show_entries","format=duration:stream=codec_name,codec_type","-of","json",str(mp3)],stderr=subprocess.DEVNULL))
    duration=float(probe["format"]["duration"])
    require(len(probe["streams"])==1 and probe["streams"][0]["codec_name"]=="mp3" and probe["streams"][0]["codec_type"]=="audio" and abs(duration-len(voice)/24000)<0.5,"Encoded audio mismatch")
    audio=mp3.read_bytes()
    require(0<len(audio)<=12_000_000,"Encoded size outside bounds")
    result={"edition":"mm-2026-12-07","sourceSHA256":hashlib.sha256(raw).hexdigest(),"audioSHA256":hashlib.sha256(audio).hexdigest(),"bytes":len(audio),"duration":duration,"paragraphsSynthesized":len(paragraphs),"model":evidence,"voice":"af_heart","speed":0.75,"fullDecodeVerified":True,"transcriptIndependentlyVerified":False,"listeningApproved":False,"commercialRightsVerified":False,"published":False}
    evidence_path=root/"candidate-evidence.json"
    with evidence_path.open("x") as f: json.dump(result,f,sort_keys=True)
    evidence_path.chmod(0o600)
    return result
if __name__=="__main__":
    try:
        # Libraries can print input or error payloads; suppress them completely.
        with open(os.devnull,"w") as sink, contextlib.redirect_stdout(sink),contextlib.redirect_stderr(sink):
            if sys.argv[1]=="model": prepare_model();result=None
            elif sys.argv[1]=="render": result=render()
            else: raise ValueError("Invalid mode")
        if result is not None: print("CANDIDATE EVIDENCE: "+json.dumps(result,sort_keys=True))
        else: print("PASS: model snapshot and declared license pinned")
    except Exception: sys.exit("BLOCKED: private narration preparation failed; no private text or credentials emitted")
