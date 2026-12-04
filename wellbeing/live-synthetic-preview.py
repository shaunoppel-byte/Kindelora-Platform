"""Live Preview synthetic audio smoke. No customer-facing media, real members or charges."""
import datetime as dt
import hashlib
import json
import os
import re
import secrets
import sys
import time
import urllib.parse
import urllib.request
import urllib.error
import subprocess
import tempfile
from pathlib import Path
from importlib import import_module

NAME = "kindelora-wellbeing-preview"
BRANCH = "wellbeing-live-synthetic-runtime"
EXPECTED_COMMIT = "04dedcf7a3639504055d7528b0e9406bbb336c0e"
RELEASE = "KINDELORA_WELLBEING_RELEASE_APPROVED"
PROJECT = "/pages/projects/kindelora"
PAYMENT_FLAGS = (
    "PAYFAST_LIVE_CHECKOUT_ENABLED", "PAYFAST_LIVE_ITN_ENABLED",
    "PAYFAST_LIVE_RENEWAL_ITN_ENABLED", "PAYFAST_LIVE_INITIAL_RECURRING_LINK_ENABLED",
    "KINDELORA_PLUS_CHECKOUT_RELEASE_APPROVED", "PAYFAST_SANDBOX_CHECKOUT_ENABLED",
    "PAYFAST_SANDBOX_ITN_ENABLED", "KINDELORA_WELLBEING_RELEASE_APPROVED",
)
UUID = r"[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}"
EXPECTED_TABLES = {"members","member_sessions","member_login_limits","member_invitations",
    "member_email_verifications","member_registration_limits","plus_customers","plus_orders",
    "plus_payment_events","plus_subscriptions"}

class Stop(Exception):
    pass

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None

opener = urllib.request.build_opener(NoRedirect())

def require(ok, message):
    if not ok:
        raise Stop(message)

def iso(minutes=0):
    return (dt.datetime.now(dt.timezone.utc)+dt.timedelta(minutes=minutes)).isoformat(timespec="milliseconds").replace("+00:00","Z")

def binding(config, family, field):
    return {k:v[field] for k,v in (config.get(family) or {}).items()}

def disabled(env, key):
    value=env.get(key)
    return value is None or (isinstance(value,dict) and value.get("type")=="plain_text" and value.get("value")=="false")

def validate(configs, target, active=False):
    prod, prev=configs["production"],configs["preview"]
    pd,sd=binding(prod,"d1_databases","id"),binding(prev,"d1_databases","id")
    pr,sr=binding(prod,"r2_buckets","name"),binding(prev,"r2_buckets","name")
    require(bool(pd.get("DB")) and sd=={"DB":target} and not set(pd.values())&set(sd.values()),"D1 isolation failed")
    require(pr.get("WELLBEING_PRIVATE")=="kindelora-wellbeing-production" and sr=={"WELLBEING_PRIVATE":NAME} and not set(pr.values())&set(sr.values()),"R2 isolation failed")
    for key in ("kv_namespaces","durable_object_namespaces","services","service_bindings","hyperdrive_bindings","queue_producers","queues","vectorize_bindings","analytics_engine_datasets","ai_bindings","ai"):
        require(not prev.get(key),"Unexpected additional Preview binding")
    env=prev.get("env_vars") or {}
    require(all(disabled(env,key) for key in PAYMENT_FLAGS if key!=RELEASE),"Preview payment flag not inactive")
    require(disabled(prod.get("env_vars") or {},RELEASE),"Production release must remain inactive")
    require(env.get(RELEASE)=={"type":"plain_text","value":"true"} if active else disabled(env,RELEASE),"Unexpected Preview release flag")
    return prod,prev,env

def main():
    require(os.environ.get("CONFIRM")=="SYNTHETIC_PREVIEW_ONLY_FREE_HEADROOM_VERIFIED","Confirmation missing")
    account=os.environ.get("CF_ACCOUNT") or os.environ.get("CF_ACCOUNT_VAR","")
    pages=os.environ.get("PAGES_TOKEN","")
    resources=os.environ.get("RESOURCE_TOKEN","")
    require(re.fullmatch(r"[0-9a-fA-F]{32}",account) and pages and resources,"Required credentials unavailable")
    base="https://api.cloudflare.com/client/v4/accounts/"+account
    def api(path,token,method="GET",data=None,ctype="application/json"):
        if isinstance(data,dict):
            data=json.dumps(data).encode()
        req=urllib.request.Request(base+path,data=data,method=method,headers={"Authorization":"Bearer "+token,"Accept":"application/json","Content-Type":ctype})
        with opener.open(req,timeout=20) as response:
            payload=json.load(response)
        require(payload.get("success") and payload.get("result") is not None,"Cloudflare API unsuccessful")
        return payload["result"]
    def project():
        return api(PROJECT,pages)
    dbs=api("/d1/database?"+urllib.parse.urlencode({"name":NAME,"per_page":100}),resources)
    require(isinstance(dbs,list) and len(dbs)<100,"D1 inventory ambiguous")
    found=[d for d in dbs if d.get("name")==NAME]
    target=found[0].get("uuid") if len(found)==1 else None
    require(isinstance(target,str) and re.fullmatch(UUID,target),"Dedicated D1 identity unavailable")
    before=project()
    require(before.get("production_branch")=="main" and BRANCH!="main","Production branch guard failed")
    prod,prev,env=validate(before["deployment_configs"],target)
    # Permit only a fresh setup or the exact auth configuration left by our prior empty-DB smoke.
    auth_keys={"MEMBER_AUTH_ENABLED","MEMBER_AUTH_PEPPER"}
    existing_auth=set(env)&auth_keys
    require(set(env)<=set(PAYMENT_FLAGS)|auth_keys,"Unexpected Preview variables")
    require(not existing_auth or (existing_auth==auth_keys and env["MEMBER_AUTH_ENABLED"].get("type")=="plain_text" and env["MEMBER_AUTH_ENABLED"].get("value")=="true" and env["MEMBER_AUTH_PEPPER"].get("type")=="secret_text"),"Unexpected Preview authentication configuration")
    # Existing test pepper can be rotated only after verifying every isolated table is empty.
    preserved_env={k:v for k,v in env.items() if k not in auth_keys}
    path="/r2/buckets/"+NAME
    bucket=api(path,resources)
    managed=api(path+"/domains/managed",resources)
    custom=api(path+"/domains/custom",resources)
    require(bucket.get("name")==NAME and bucket.get("storage_class")=="Standard" and managed.get("enabled") is False and custom.get("domains")==[],"Preview bucket privacy failed")
    # Existing token S3 compatibility was independently verified in run 47270373172.
    access,secret=import_module("check-existing-r2-s3").derive(account,resources)
    import boto3
    from botocore.config import Config
    from botocore.exceptions import ClientError
    s3=boto3.client("s3",endpoint_url="https://"+account+".r2.cloudflarestorage.com",region_name="auto",aws_access_key_id=access,aws_secret_access_key=secret,config=Config(signature_version="s3v4",s3={"addressing_style":"path"},connect_timeout=15,read_timeout=30,retries={"total_max_attempts":2},request_checksum_calculation="when_required",response_checksum_validation="when_required"))
    def approved_empty():
        listing=s3.list_objects_v2(Bucket=NAME,Prefix="approved/",MaxKeys=1)
        return not listing.get("Contents") and not listing.get("IsTruncated")
    require(approved_empty(),"Preview approved namespace is not empty")
    def query(sql,params=()):
        result=api("/d1/database/"+target+"/query",resources,"POST",{"sql":sql,"params":list(params)})
        require(isinstance(result,list) and len(result)==1 and result[0].get("success"),"Preview D1 query unsuccessful")
        return result[0].get("results") or []
    tables={r["name"] for r in query("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%'")}
    require(tables==EXPECTED_TABLES,"Preview schema mismatch")
    require(all(query("SELECT COUNT(*) AS n FROM "+name)[0]["n"]==0 for name in sorted(tables)),"Preview database must be empty")
    pepper=secrets.token_hex(32)
    suffix=secrets.token_hex(12)
    plus_id="wellbeing-qa-plus-"+suffix
    free_id="wellbeing-qa-free-"+suffix
    customer="wellbeing-qa-customer-"+suffix
    subscription="wellbeing-qa-subscription-"+suffix
    tokens={plus_id:secrets.token_hex(32),free_id:secrets.token_hex(32)}
    updated=False
    seeded=False
    deployment_id=None
    attempted=[]
    fixture_id="soundscapes-15"
    # Generate a deliberately synthetic test tone, not a wellbeing recording.
    with tempfile.TemporaryDirectory() as tmp:
        audio=Path(tmp)/"fixture.mp3"
        subprocess.run(["ffmpeg","-v","error","-f","lavfi","-i","sine=frequency=220:sample_rate=24000:duration=30","-af","volume=0.05","-c:a","libmp3lame","-b:a","64k",str(audio)],check=True,timeout=30)
        raw=audio.read_bytes()
    require(0<len(raw)<500000,"Unexpected synthetic audio size")
    digest=hashlib.sha256(raw).hexdigest()
    session={"id":fixture_id,"title":"QA synthetic fixture — not customer content","duration":30,"cues":[],"approved":True,"mode":"recorded","creator":"Automated QA","attribution":"Synthetic tone for isolated transport testing only"}
    catalogue={"approved":True,"sessions":[{k:session[k] for k in ("id","title","duration","approved")}]}
    objects=[
        ("approved/audio/"+fixture_id+".mp3",raw,"audio/mpeg",{"approved":"true","commercialrightsverified":"true","qa_run":suffix}),
        ("approved/sessions/"+fixture_id+".json",json.dumps(session).encode(),"application/json",{"qa_run":suffix}),
        ("approved/catalogue.json",json.dumps(catalogue).encode(),"application/json",{"qa_run":suffix})
    ]
    def own_object(item):
        key,data,ctype,metadata=item
        obj=s3.get_object(Bucket=NAME,Key=key)
        try: received=obj["Body"].read(len(data)+1)
        finally: obj["Body"].close()
        require(received==data and obj.get("Metadata")==metadata and obj.get("ContentType")==ctype,"Fixture ownership/metadata mismatch")
    def set_preview_flag(value):
        api(PROJECT,pages,"PATCH",{"deployment_configs":{"preview":{"env_vars":{
            **preserved_env,RELEASE:{"type":"plain_text","value":value},
            "MEMBER_AUTH_ENABLED":{"type":"plain_text","value":"true"},
            "MEMBER_AUTH_PEPPER":{"type":"secret_text","value":pepper}}}}})
    try:
        # Never overwrite existing objects. Store only clearly marked test-only fixtures.
        for item in objects:
            key,data,ctype,metadata=item
            attempted.append(item)
            s3.put_object(Bucket=NAME,Key=key,Body=data,ContentType=ctype,Metadata=metadata,IfNoneMatch="*")
            own_object(item)
        print("PASS: synthetic Preview-only S3 conditional writes and approval metadata readback")
        # Recheck configuration before activating isolated Preview only.
        require(project()["deployment_configs"]==before["deployment_configs"],"Configuration changed before Preview test")
        updated=True
        set_preview_flag("true")
        after=project()
        p,v,e=validate(after["deployment_configs"],target,active=True)
        require(p==prod,"Unexpected production configuration difference")
        require(all(v.get(k)==value for k,value in prev.items() if k != "env_vars"),"Unexpected Preview configuration difference")
        require(e.get("MEMBER_AUTH_ENABLED",{}).get("value")=="true" and e.get("MEMBER_AUTH_PEPPER",{}).get("type")=="secret_text","Preview auth readback failed")
        require(set(e)==set(env)|{"MEMBER_AUTH_ENABLED","MEMBER_AUTH_PEPPER",RELEASE},"Unexpected Preview variables")
        require(all(e.get(k)==value for k,value in preserved_env.items() if k!=RELEASE),"Preview payment flag changed")
        print("PASS: isolated synthetic Preview release configured; production unchanged")
        seeded=True
        for member_id,token in tokens.items():
            query("INSERT INTO members(id,email_normalized,password_salt,password_hash,email_verified_at) VALUES(?,?,?,?,?)",
                  (member_id,member_id+"@example.invalid",secrets.token_hex(32),secrets.token_hex(32),iso()))
            query("INSERT INTO member_sessions(token_hash,member_id,expires_at) VALUES(?,?,?)",
                  (hashlib.sha256((token+pepper).encode()).hexdigest(),member_id,iso(10)))
        query("INSERT INTO plus_customers(id,identity_subject) VALUES(?,?)",(customer,plus_id))
        query("INSERT INTO plus_subscriptions(id,customer_id,brand,status,current_period_end) VALUES(?,?,?,?,?)",
              (subscription,customer,"KIN","active",iso(10)))
        print("PASS: ephemeral synthetic free and PLUS identities seeded; no payment rows")
        boundary="wellbeing-"+secrets.token_hex(12)
        form=("--"+boundary+"\r\nContent-Disposition: form-data; name=\"branch\"\r\n\r\n"+BRANCH+"\r\n--"+boundary+"--\r\n").encode()
        dep=api(PROJECT+"/deployments",pages,"POST",form,"multipart/form-data; boundary="+boundary)
        require(dep.get("environment")=="preview" and dep.get("deployment_trigger",{}).get("metadata",{}).get("branch")==BRANCH,"Deployment is not the named Preview branch")
        deployment_id=dep.get("id")
        require(isinstance(deployment_id,str) and re.fullmatch(UUID,deployment_id),"Deployment identity invalid")
        for _ in range(36):
            dep=api(PROJECT+"/deployments/"+deployment_id,pages)
            require(dep.get("environment")=="preview" and dep.get("deployment_trigger",{}).get("metadata",{}).get("branch")==BRANCH,"Deployment boundary changed")
            latest=dep.get("latest_stage") or {}
            if latest.get("status") in ("failure","canceled","cancelled"):
                raise Stop("Preview build failed")
            if latest.get("name")=="deploy" and latest.get("status")=="success":
                break
            time.sleep(5)
        else:
            raise Stop("Preview build not completed within bounded test")
        require(dep.get("deployment_trigger",{}).get("metadata",{}).get("commit_hash")==EXPECTED_COMMIT,"Unexpected Preview commit")
        origin=dep.get("url","")
        parsed=urllib.parse.urlsplit(origin)
        require(parsed.scheme=="https" and re.fullmatch(r"[a-z0-9-]+\.kindelora\.pages\.dev",parsed.hostname or "") and not parsed.username and not parsed.password and parsed.port is None and parsed.path in ("","/") and not parsed.query and not parsed.fragment,"Unexpected Preview origin")
        child={**os.environ,"QA_PREVIEW_ORIGIN":origin.rstrip("/"),"QA_PLUS_TOKEN":tokens[plus_id],"QA_FREE_TOKEN":tokens[free_id],"QA_AUDIO_SHA256":digest}
        for key in ("PAGES_TOKEN","RESOURCE_TOKEN","CF_ACCOUNT","CF_ACCOUNT_VAR"):
            child.pop(key,None)
        subprocess.run(["node","--experimental-default-type=module","wellbeing/live-synthetic-browser.mjs"],env=child,check=True,timeout=150)
    finally:
        # Independent cleanup steps: a failure in one must not prevent the others.
        failures=[]
        if updated:
            try: set_preview_flag("false")
            except Exception: failures.append("disable Preview release")
        if seeded:
            try:
                query("DELETE FROM plus_subscriptions WHERE id=? AND customer_id=?",(subscription,customer))
                query("DELETE FROM plus_customers WHERE id=? AND identity_subject=?",(customer,plus_id))
                for member_id in tokens:
                    query("DELETE FROM member_sessions WHERE member_id=?",(member_id,))
                    query("DELETE FROM members WHERE id=?",(member_id,))
                require(all(query("SELECT COUNT(*) AS n FROM "+name)[0]["n"]==0 for name in sorted(tables)),"Synthetic fixture cleanup incomplete")
            except Exception: failures.append("synthetic D1 cleanup")
        for item in reversed(attempted):
            try:
                try: own_object(item)
                except ClientError as exc:
                    if exc.response.get("ResponseMetadata",{}).get("HTTPStatusCode")==404: continue
                    raise
                s3.delete_object(Bucket=NAME,Key=item[0])
            except Exception: failures.append("synthetic R2 cleanup")
        try:
            require(approved_empty(),"Approved fixture namespace not empty")
            current=project()["deployment_configs"]
            validate(current,target)
            require(current["production"]==prod,"Production configuration changed")
        except Exception: failures.append("final isolation readback")
        # A Preview deployment snapshot may retain the prior flag. Delete only the
        # exact confirmed test deployment, never an existing or production deployment.
        if deployment_id:
            try:
                dep=api(PROJECT+"/deployments/"+deployment_id,pages)
                require(dep.get("environment")=="preview" and dep.get("deployment_trigger",{}).get("metadata",{}).get("branch")==BRANCH,"Unexpected deployment ownership")
                req=urllib.request.Request(base+PROJECT+"/deployments/"+deployment_id,method="DELETE",headers={"Authorization":"Bearer "+pages})
                with opener.open(req,timeout=20) as r: require(json.load(r).get("success") is True,"Preview deployment delete failed")
            except Exception: failures.append("test deployment deletion")
        require(not failures,"Cleanup requires investigation: "+", ".join(failures))
        print("PASS: synthetic objects and identities removed, Preview disabled, test deployment removed, production unchanged")
    print("PASS: live synthetic Preview transport verified. Actual release recording acceptance and installed App remain outstanding.")

if __name__=="__main__":
    try:
        main()
    except Stop as exc:
        sys.exit("BLOCKED: "+str(exc))
    except urllib.error.HTTPError as exc:
        sys.exit("BLOCKED: HTTP "+str(exc.code)+"; inspect state before retry")
    except Exception:
        sys.exit("BLOCKED: unexpected staging error; inspect state before retry")
