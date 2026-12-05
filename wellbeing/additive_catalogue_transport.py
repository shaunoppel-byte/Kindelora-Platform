"""Conditional catalogue transport primitive. No CLI, credentials, config edits or automatic deployment.
Call only from a separately authorised, audited release orchestrator.
"""
import hashlib
import json
import re
from dataclasses import dataclass

CATALOGUE = "approved/catalogue.json"
BUCKETS = {"kindelora-wellbeing-preview", "kindelora-wellbeing-production"}
ID = re.compile(r"(?:(?:breathe|meditate)-(?:0[1-9]|10)|(?:sleep|reset|soundscapes)-(?:0[1-9]|1[0-5])|daily-calm-0[1-5])")
def require(value, message):
    if not value:
        raise ValueError(message)
def sha(raw):
    return hashlib.sha256(raw).hexdigest()
@dataclass(frozen=True)
class Snapshot:
    raw: bytes
    etag: str
    content_type: str
    metadata: dict

def read_snapshot(client,bucket,key,limit=100*1024*1024):
    require(bucket in BUCKETS,"Unexpected bucket")
    response=client.get_object(Bucket=bucket,Key=key)
    try:
        raw=response["Body"].read(limit+1)
    finally:
        response["Body"].close()
    require(0<len(raw)<=limit,"Invalid object length")
    etag=response.get("ETag","")
    require(re.fullmatch(r'"[a-fA-F0-9]{32}(?:-[0-9]+)?"',etag),"Missing strong ETag")
    return Snapshot(raw,etag,response.get("ContentType",""),response.get("Metadata",{}))

def catalogue(raw):
    data=json.loads(raw)
    require(isinstance(data,dict) and data.get("approved") is True,"Unapproved catalogue")
    rows=data.get("sessions")
    require(isinstance(rows,list) and 0<len(rows)<=70,"Invalid catalogue size")
    seen=set()
    for row in rows:
        require(isinstance(row,dict) and isinstance(row.get("id"),str) and ID.fullmatch(row["id"]) and row["id"] not in seen and row.get("approved") is True and isinstance(row.get("title"),str) and 0<len(row["title"].strip())<=120 and type(row.get("duration")) is int and 1<=row["duration"]<=3600,"Invalid session")
        seen.add(row["id"])
    return data

def assert_additive(before,after):
    base,new=catalogue(before),catalogue(after)
    old=base["sessions"]
    require(len(new["sessions"])>len(old) and new["sessions"][:len(old)]==old,"Existing catalogue entries changed or removed")
    require({k:v for k,v in base.items() if k!="sessions"}=={k:v for k,v in new.items() if k!="sessions"},"Catalogue metadata changed")
    return new["sessions"][len(old):]

def verify_objects(client,bucket,added,expected):
    keys={f"approved/audio/{s['id']}.mp3" for s in added}|{f"approved/sessions/{s['id']}.json" for s in added}
    require(set(expected)==keys,"Unexpected or missing staged objects")
    for row in added:
        for folder,extension,content_type,metadata in (("audio","mp3","audio/mpeg",{"approved":"true","commercialrightsverified":"true"}),("sessions","json","application/json",{})):
            key=f"approved/{folder}/{row['id']}.{extension}"
            obj=read_snapshot(client,bucket,key)
            require(sha(obj.raw)==expected[key] and obj.content_type==content_type and obj.metadata==metadata,"Staged object or metadata mismatch")
            if folder=="sessions":
                detail=json.loads(obj.raw)
                require(all(detail.get(k)==row[k] for k in ("id","title","duration","approved")),"Session detail mismatch")

def publish_catalogue(client,bucket,baseline,proposed,expected_objects,baseline_sha,proposed_sha):
    """Atomic conditional publication only after caller has completed release gates."""
    require(isinstance(baseline,Snapshot) and sha(baseline.raw)==baseline_sha and sha(proposed)==proposed_sha,"Catalogue pin mismatch")
    added=assert_additive(baseline.raw,proposed)
    require(baseline.content_type=="application/json","Unexpected catalogue type")
    current=read_snapshot(client,bucket,CATALOGUE)
    require(current==baseline,"Concurrent catalogue change")
    verify_objects(client,bucket,added,expected_objects)
    # No unconditional overwrite or retries on ambiguous write outcomes.
    response=client.put_object(Bucket=bucket,Key=CATALOGUE,Body=proposed,ContentType=baseline.content_type,Metadata=baseline.metadata,IfMatch=baseline.etag)
    after=read_snapshot(client,bucket,CATALOGUE)
    require(after.raw==proposed and after.etag==response.get("ETag") and after.content_type==baseline.content_type and after.metadata==baseline.metadata,"Publication readback mismatch; reconcile manually")
    return after

def restore_catalogue(client,bucket,baseline,published):
    """Rollback only the exact known publication; never delete audio or touch flags."""
    require(isinstance(baseline,Snapshot) and isinstance(published,Snapshot),"Missing publication snapshots")
    assert_additive(baseline.raw,published.raw)
    require(read_snapshot(client,bucket,CATALOGUE)==published,"Catalogue changed; stop rollback")
    response=client.put_object(Bucket=bucket,Key=CATALOGUE,Body=baseline.raw,ContentType=baseline.content_type,Metadata=baseline.metadata,IfMatch=published.etag)
    restored=read_snapshot(client,bucket,CATALOGUE)
    require(restored.raw==baseline.raw and restored.etag==response.get("ETag") and restored.content_type==baseline.content_type and restored.metadata==baseline.metadata,"Rollback readback mismatch")
    return restored
