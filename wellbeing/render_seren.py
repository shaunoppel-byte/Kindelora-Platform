"""Draft-only local renderer. Requires preinstalled Kokoro and locally cached model/voice assets."""
import argparse
import json
import os
from pathlib import Path
import tempfile

os.environ["HF_HUB_OFFLINE"]="1"
os.environ["TRANSFORMERS_OFFLINE"]="1"
os.environ["CUDA_VISIBLE_DEVICES"]=""

def render(plan, output):
    if plan.get("voiceId")!="af_heart" or plan.get("speed")!=0.75:
        raise ValueError("Unexpected voice configuration")
    if plan.get("approved") is not False:
        raise ValueError("Draft plans only")
    from kokoro import KPipeline
    import numpy as np
    import soundfile as sf
    from master_audio import master
    pipeline=KPipeline(lang_code="a",repo_id="hexgrad/Kokoro-82M",device="cpu")
    with tempfile.TemporaryDirectory() as tmp:
        source=Path(tmp)
        for i,cue in enumerate(plan["cues"]):
            chunks=[np.asarray(audio) for _,_,audio in pipeline(cue["text"],voice="af_heart",speed=0.75)]
            if not chunks: raise ValueError(f"No audio for cue {i}")
            audio=np.concatenate(chunks)
            if not np.isfinite(audio).all() or not np.any(audio):
                raise ValueError(f"Invalid audio for cue {i}")
            if len(audio)>cue["windowSeconds"]*24000:
                raise ValueError(f"Cue {i} exceeds window; revise editorial timing")
            peak=float(np.max(np.abs(audio)))
            audio=audio*(0.85/peak)
            sf.write(source/f"{i:02d}.wav",audio,24000,subtype="PCM_16")
        master(plan,source,output)

if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("plan",type=Path)
    p.add_argument("output",type=Path)
    a=p.parse_args()
    render(json.loads(a.plan.read_text()),a.output)
