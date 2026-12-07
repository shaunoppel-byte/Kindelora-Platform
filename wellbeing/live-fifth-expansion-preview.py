"""Live Preview fourteen accepted masters; isolated expiring QA identities; production read-only."""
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
from fifth_expansion_plan import BASELINE,CONFIRM,load_package,proposed

NAME = "kindelora-wellbeing-preview"
BRANCH = "wellbeing-first-expansion-runtime"
EXPECTED_COMMIT = "4052b6e7b732965e15ea002e8eb1bb8c6968c4d4"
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
    require((prod.get("env_vars") or {}).get(RELEASE)=={"type":"plain_text","value":"true"},"Production release must remain active")
    require(env.get(RELEASE)=={"type":"plain_text","value":"true"} if active else disabled(env,RELEASE),"Unexpected Preview release flag")
    return prod,prev,env

def main():
    require(os.environ.get("CONFIRM")==CONFIRM,"Explicit content-release confirmation missing")
    print("Explicit content release; fresh installed App QA deferred",flush=True)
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
    require(os.environ.get("GITHUB_REF")=="refs/heads/main" and os.environ.get("GITHUB_REPOSITORY")=="shaunoppel-byte/Kindelora-Platform","Unexpected QA workflow branch")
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
    from additive_catalogue_transport import catalogue,read_snapshot,sha,assert_additive,CATALOGUE
    production_bucket="kindelora-wellbeing-production"
    expected_production=BASELINE
    new_rows,package=load_package()
    root=Path(__file__).resolve().parent
    review=json.loads((root/"first-expansion-source-review.json").read_text())
    evidence=json.loads((root/"nps-batch-02-technical-evidence.json").read_text())
    pins={p["candidate"]:p for p in evidence["recordings"]}
    original={"breathe-01":"f6aa475ecf7dd18c996110a41bda965b52c8e93f3c2a7f2eae8f0e3dee30a9f6","reset-01":"9778bb43503ebe0760bc195a017e340b41244753712ae61d521c7e99c6184620","sleep-01":"0967a5d161196332d422da7ade180204c7297e4aed59c7e0b204e781b620919e","meditate-01":"58ec4c4866ed0826fc9aa25f89c7c774adf62f967da1efb4fd216d4a84f0a729","daily-calm-01":"120c0a1940e91290a45518beeae0524f2a32a1b569de1579d541f097e792ea70","soundscapes-01":"acb01230839cf3b452a13ac746fd684b2acb8b3ab05e753d300fdcf42f8f0525"}
    original.update({r["id"]:pins[r["candidate"]]["sourceSha256"] for r in review["selected"]})
    original["soundscapes-05"]=pins["moraine-evening"]["sourceSha256"]
    batch_pins={p["candidate"]:p for p in json.loads((root/"batch-03-technical-evidence.json").read_text())["recordings"]}
    original.update({"soundscapes-06":batch_pins["medicine-bow-tundra"]["sourceSha256"],"soundscapes-07":batch_pins["gem-lake-wind"]["sourceSha256"]})
    original["soundscapes-08"]=batch_pins["moraine-wetland-dawn"]["sourceSha256"]
    require(len(original)==13,"Unexpected prior master pins")
    expected_new={"soundscapes-09":{"sourceBytes":11482427,"sourceSha256":"d52351a28e95e72ad2ac74ad80025c6f60130f9f08316e126e890df42287816a"}}
    def verify_package():
        p=read_snapshot(s3,production_bucket,CATALOGUE,256*1024)
        v=read_snapshot(s3,NAME,CATALOGUE,256*1024)
        require(sha(p.raw)==expected_production and v.raw==proposed(p.raw,new_rows),"Exact catalogue pins changed")
        base_rows=catalogue(p.raw)["sessions"]
        added=assert_additive(p.raw,v.raw)
        require(len(base_rows)==13 and {r["id"] for r in base_rows}==set(original) and len(added)==1 and {r["id"] for r in added}==set(expected_new),"Unexpected catalogue inventory")
        for row in base_rows+added:
            sid=row["id"]
            detail=read_snapshot(s3,NAME,"approved/sessions/"+sid+".json",256*1024)
            require(detail.content_type=="application/json" and detail.metadata=={} and all(json.loads(detail.raw).get(k)==row[k] for k in ("id","title","duration","approved")),"Preview session detail mismatch")
            audio=read_snapshot(s3,NAME,"approved/audio/"+sid+".mp3",64*1024*1024)
            require(audio.content_type=="audio/mpeg" and audio.metadata=={"approved":"true","commercialrightsverified":"true"},"Preview audio approval metadata mismatch")
            if sid in original:
                require(sha(audio.raw)==original[sid],"Original Preview master changed")
                prod_audio=read_snapshot(s3,production_bucket,"approved/audio/"+sid+".mp3",64*1024*1024)
                prod_detail=read_snapshot(s3,production_bucket,"approved/sessions/"+sid+".json",256*1024)
                require((prod_audio.raw,prod_audio.content_type,prod_audio.metadata)==(audio.raw,audio.content_type,audio.metadata) and (prod_detail.raw,prod_detail.content_type,prod_detail.metadata)==(detail.raw,detail.content_type,detail.metadata),"Original production/Preview object parity changed")
            else:
                pin=expected_new[sid]
                require(len(audio.raw)==pin["sourceBytes"] and sha(audio.raw)==pin["sourceSha256"],"Expansion master changed")
                require((audio.raw,audio.content_type,audio.metadata)==package["approved/audio/"+sid+".mp3"] and (detail.raw,detail.content_type,detail.metadata)==package["approved/sessions/"+sid+".json"],"Audited package differs from staged object")
        require(read_snapshot(s3,production_bucket,CATALOGUE,256*1024)==p and read_snapshot(s3,NAME,CATALOGUE,256*1024)==v,"Concurrent catalogue change")
    verify_package()
    print("PASS: fourteen exact Preview masters and thirteen original production masters; pinned additive catalogue verified")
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
    original_error=None
    def set_preview_flag(value):
        api(PROJECT,pages,"PATCH",{"deployment_configs":{"preview":{"env_vars":{
            **preserved_env,RELEASE:{"type":"plain_text","value":value},
            "MEMBER_AUTH_ENABLED":{"type":"plain_text","value":"true"},
            "MEMBER_AUTH_PEPPER":{"type":"secret_text","value":pepper}}}}})
    try:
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
        print("PASS: isolated approved Preview release configured; production unchanged")
        seeded=True
        for member_id,token in tokens.items():
            query("INSERT INTO members(id,email_normalized,password_salt,password_hash,email_verified_at) VALUES(?,?,?,?,?)",
                  (member_id,member_id+"@example.invalid",secrets.token_hex(32),secrets.token_hex(32),iso()))
            query("INSERT INTO member_sessions(token_hash,member_id,expires_at) VALUES(?,?,?)",
                  (hashlib.sha256((token+pepper).encode()).hexdigest(),member_id,iso(30)))
        query("INSERT INTO plus_customers(id,identity_subject) VALUES(?,?)",(customer,plus_id))
        query("INSERT INTO plus_subscriptions(id,customer_id,brand,status,current_period_end) VALUES(?,?,?,?,?)",
              (subscription,customer,"KIN","active",iso(30)))
        print("PASS: ephemeral synthetic free and PLUS identities seeded; no payment rows")
        boundary="wellbeing-"+secrets.token_hex(12)
        form=("--"+boundary+"\r\nContent-Disposition: form-data; name=\"branch\"\r\n\r\n"+BRANCH+"\r\n--"+boundary+"--\r\n").encode()
        dep=api(PROJECT+"/deployments",pages,"POST",form,"multipart/form-data; boundary="+boundary)
        require(dep.get("environment")=="preview" and dep.get("deployment_trigger",{}).get("metadata",{}).get("branch")==BRANCH,"Deployment is not the named Preview branch")
        deployment_id=dep.get("id")
        require(isinstance(deployment_id,str) and re.fullmatch(UUID,deployment_id),"Deployment identity invalid")
        prior_stage=None
        for _ in range(120):
            dep=api(PROJECT+"/deployments/"+deployment_id,pages)
            require(dep.get("environment")=="preview" and dep.get("deployment_trigger",{}).get("metadata",{}).get("branch")==BRANCH,"Deployment boundary changed")
            latest=dep.get("latest_stage") or {}
            state=(latest.get("name"),latest.get("status"))
            if state!=prior_stage:
                print("Active Preview deployment stage:",state,flush=True)
                prior_stage=state
            if latest.get("status") in ("failure","canceled","cancelled","skipped"):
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
        child={**os.environ,"QA_PREVIEW_ORIGIN":origin.rstrip("/"),"QA_PLUS_TOKEN":tokens[plus_id],"QA_FREE_TOKEN":tokens[free_id],"QA_FIFTH_EXPANSION":"true"}
        for key in ("PAGES_TOKEN","RESOURCE_TOKEN","CF_ACCOUNT","CF_ACCOUNT_VAR"):
            child.pop(key,None)
        subprocess.run(["node","--experimental-default-type=module","wellbeing/live-approved-browser.mjs"],env=child,check=True,timeout=420)
        print("DEFERRED: fresh installed desktop PWA acceptance; all live browser and cleanup gates remain mandatory",flush=True)
    except BaseException as exc:
        original_error=type(exc).__name__+(": "+str(exc) if isinstance(exc,Stop) else "")
        print("BLOCKED: initial Preview test failure:",original_error,flush=True)
        raise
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
        try:
            verify_package()
            current=project()["deployment_configs"]
            validate(current,target)
            require(current["production"]==prod,"Production configuration changed")
        except Exception: failures.append("final isolation readback")
        # A Preview deployment snapshot may retain the prior flag. Delete only the
        # exact confirmed test deployment, never an existing or production deployment.
        if deployment_id and not failures:
            try: import_module("retire-first-expansion-preview").retire(api,opener,base,pages,deployment_id,current)
            except urllib.error.HTTPError as exc: failures.append("test deployment retirement HTTP "+str(exc.code))
            except ValueError as exc: failures.append("test deployment retirement: "+str(exc))
            except Exception as exc: failures.append("test deployment retirement: "+type(exc).__name__)
        elif deployment_id: failures.append("test deployment retirement deferred pending cleanup")
        require(not failures,"Cleanup requires investigation: "+", ".join(failures)+( "; initial failure: "+original_error if original_error else ""))
        print("PASS: accepted package retained privately, synthetic identities removed, Preview disabled, test deployment retired, production unchanged")
    print("PASS: fourteen-master live Preview browser acceptance and isolated cleanup; installedDesktopPwaVerified=false; physical mobile installation and production remain outstanding.")

if __name__=="__main__":
    try:
        main()
    except Stop as exc:
        sys.exit("BLOCKED: "+str(exc))
    except urllib.error.HTTPError as exc:
        sys.exit("BLOCKED: HTTP "+str(exc.code)+"; inspect state before retry")
    except Exception:
        sys.exit("BLOCKED: unexpected staging error; inspect state before retry")
