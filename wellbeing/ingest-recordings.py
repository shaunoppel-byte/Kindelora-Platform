import hashlib,json,pathlib,re,sys,shutil
def ingest(source,dest,category):
    if category not in ("sleep","soundscapes"): raise ValueError("Unsupported source category")
    source=pathlib.Path(source);dest=pathlib.Path(dest)
    entries=json.loads((source/"register.json").read_text())
    candidates={}
    seen_hashes=set()
    for e in entries:
        review=e.get("reviewAudio",{})
        if category=="soundscapes" and (not review or review.get("directReuseCandidate") is not True): continue
        name=review.get("file",e["id"]+".mp3")
        if pathlib.Path(name).name!=name or not name.endswith(".mp3"): raise ValueError("Invalid filename")
        digest=review.get("sha256",e.get("sha256"))
        duration=review.get("durationSeconds",e.get("durationSeconds"))
        if not digest or not duration or not 1<=duration<=3600: continue
        p=source/name
        if hashlib.sha256(p.read_bytes()).hexdigest()!=digest: raise ValueError("Checksum mismatch")
        if digest in seen_hashes: continue
        seen_hashes.add(digest)
        key=re.sub(r"_(64|128)kb\.mp3$",".mp3",e.get("download",name))
        if key not in candidates or e.get("download","").endswith("_128kb.mp3"): candidates[key]=(e,p,digest,duration)
    if not candidates: raise ValueError("No valid candidates")
    dest.mkdir(exist_ok=False)
    result=[]
    for i,(e,p,digest,duration) in enumerate(candidates.values(),1):
        if i> (10 if category=="sleep" else 15): break
        sid=f"{category}-{i:02}"
        shutil.copyfile(p,dest/(sid+".mp3"))
        result.append({"id":sid,"title":e.get("title",e["id"]),"duration":round(duration),"mode":"recorded","cues":[],"sha256":digest,"source":e.get("source"),"creator":e.get("creator",""),"attribution":"","sourceEvidence":e,"approved":False,"commercialRightsVerified":False})
    (dest/"release.json").write_text(json.dumps(result,indent=2))
if __name__=="__main__": ingest(*sys.argv[1:])
