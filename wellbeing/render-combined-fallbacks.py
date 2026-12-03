"""Render original fallback drafts and capture model/voice fingerprints; no release approval."""
import hashlib, json, os, pathlib, subprocess, sys
from importlib import import_module
transfer=import_module("transfer-private-draft")

def main():
    from huggingface_hub import hf_hub_download
    repo="hexgrad/Kokoro-82M"
    # Cache and fingerprint the precise weights used by the offline renderer.
    files=["config.json","kokoro-v1_0.pth","voices/af_heart.pt"]
    config=pathlib.Path(hf_hub_download(repo,files[0]))
    revision=config.parent.name
    transfer.require(len(revision)==40 and all(x in "0123456789abcdef" for x in revision),"Model snapshot unavailable")
    evidence={"repo":repo,"revision":revision,"files":{},"approved":False,"commercialRightsVerified":False}
    for name in files+["README.md"]:
        path=pathlib.Path(hf_hub_download(repo,name,revision=revision))
        evidence["files"][name]=hashlib.sha256(path.read_bytes()).hexdigest()
    root=pathlib.Path(os.environ["RUNNER_TEMP"])/"combined-fallback-drafts"
    root.mkdir(mode=0o700,exist_ok=False)
    plans=json.loads(subprocess.check_output(["node","--input-type=module","-e","import {fallbackPlans} from './wellbeing/combined-fallback-plans.mjs';console.log(JSON.stringify(fallbackPlans));"]))
    # Pin default-ref cache to the resolved snapshot; the offline renderer uses that cached ref.
    for name in files:
        default=pathlib.Path(hf_hub_download(repo,name))
        transfer.require(hashlib.sha256(default.read_bytes()).hexdigest()==evidence["files"][name],"Default model revision changed")
    from kokoro import KPipeline
    list(KPipeline(lang_code="a",repo_id=repo,device="cpu")("Welcome.",voice="af_heart",speed=0.75))
    for name in files:
        default=pathlib.Path(hf_hub_download(repo,name,local_files_only=True))
        transfer.require(hashlib.sha256(default.read_bytes()).hexdigest()==evidence["files"][name],"Cached model revision changed")
    prepared=[]
    for plan in plans:
        sid=plan["id"]
        path=root/(sid+".json")
        path.write_text(json.dumps(plan))
        wav=root/(sid+".wav")
        subprocess.run([sys.executable,"wellbeing/render_seren.py",str(path),str(wav)],check=True,timeout=300)
        out=root/(sid+".mp3")
        duration=plan["duration"]
        graph=("[0:a]volume=-2dB[voice];[1:a]highpass=f=100,lowpass=f=1100,"
               "volume=0.12,afade=t=in:st=0:d=2,afade=t=out:st="+str(duration-4)+
               ":d=4[bed];[voice][bed]amix=inputs=2:duration=first:normalize=0[out]")
        subprocess.run(["ffmpeg","-v","error","-i",str(wav),"-f","lavfi","-i",
            "anoisesrc=color=pink:amplitude=0.18:sample_rate=24000:duration="+str(duration)+":seed=20261203",
            "-filter_complex",graph,"-map","[out]","-c:a","libmp3lame","-b:a","96k",str(out)],check=True,timeout=120)
        subprocess.run(["ffmpeg","-v","error","-xerror","-i",str(out),"-f","null","-"],check=True,timeout=120)
        probe=json.loads(subprocess.check_output(["ffprobe","-v","error","-show_entries","format=duration:stream=codec_name,codec_type","-of","json",str(out)]))
        transfer.require(len(probe["streams"])==1 and probe["streams"][0]["codec_name"]=="mp3" and probe["streams"][0]["codec_type"]=="audio" and abs(float(probe["format"]["duration"])-duration)<0.5,"Audio validation failed")
        raw=out.read_bytes()
        digest=hashlib.sha256(raw).hexdigest()
        transfer.require(0<len(raw)<4_000_000,"Draft size exceeds bound")
        prepared.append((sid,raw,digest))
        print("PASS:",sid,"technical draft validation",digest)
    print("MODEL EVIDENCE:",json.dumps(evidence,sort_keys=True))
    (root/"render-evidence.json").write_text(json.dumps({"model":evidence,"audio":{sid:digest for sid,_,digest in prepared}},sort_keys=True))
    print("STOP: render-only evidence; no storage transfer or approval.")
if __name__=="__main__":
    main()
