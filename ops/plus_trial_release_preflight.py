"""Read-only trial release audit; optional protected, explicit staging-only migration.
No raw config, account IDs, secret values, rows or error bodies printed."""
import json
import os
import pathlib
import re
import sqlite3
import sys
import urllib.request
import urllib.error

ROOT=pathlib.Path(__file__).resolve().parent
PROJECT="kindelora"
STAGING_ID="2a619e39-fd80-49f5-8a88-e42d90a965fd"
STAGING_NAME="kindelora-payfast-d1-staging"
FILES=("plus-trial-sandbox-schema.sql","plus-trial-sandbox-events.sql","plus-trial-sandbox-provider-evidence.sql","plus-trial-sandbox-hosted-schema.sql")
TRIAL_FLAGS=("PAYFAST_TRIAL_SANDBOX_HOSTED_ENABLED","PAYFAST_TRIAL_SANDBOX_RESERVATION_ENABLED","PAYFAST_TRIAL_SANDBOX_ITN_ENABLED","PAYFAST_TRIAL_SANDBOX_DB_IDENTITY_VERIFIED")
LIVE_FLAGS=("KINDELORA_PLUS_CHECKOUT_RELEASE_APPROVED","PAYFAST_LIVE_CHECKOUT_ENABLED","PAYFAST_LIVE_ITN_ENABLED","PAYFAST_LIVE_RECURRING_VERIFIED","PAYFAST_LIVE_INITIAL_RECURRING_LINK_ENABLED","PAYFAST_LIVE_RENEWAL_ITN_ENABLED")
REQUIRED=("PAYFAST_SANDBOX_MERCHANT_ID","PAYFAST_SANDBOX_MERCHANT_KEY","PAYFAST_SANDBOX_PASSPHRASE","PAYFAST_SANDBOX_ALLOWED_CIDRS","MEMBER_AUTH_PEPPER","FINANCE_OWNER_MEMBER_ID","PAYFAST_TRIAL_SANDBOX_VAULT_KEY")
class Blocked(Exception): pass
def require(ok,reason):
    if not ok: raise Blocked(reason)
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs): return None
def api(account,token,path,body=None):
    require(bool(re.fullmatch(r"[a-fA-F0-9]{32}",account or "")) and bool(token),"scoped credentials unavailable")
    req=urllib.request.Request("https://api.cloudflare.com/client/v4/accounts/"+account+path,
        data=json.dumps(body).encode() if body is not None else None,
        headers={"Authorization":"Bearer "+token,"Content-Type":"application/json","Accept":"application/json","User-Agent":"KINDELORA-trial-QA/1"})
    try:
        with urllib.request.build_opener(NoRedirect()).open(req,timeout=25) as r:
            data=json.load(r)
    except urllib.error.HTTPError as e: raise Blocked("Cloudflare API HTTP "+str(e.code)) from None
    except Exception: raise Blocked("Cloudflare API unavailable") from None
    require(data.get("success") is True,"Cloudflare API returned failure")
    return data["result"]
def binding(config,name):
    x=(config.get("d1_databases") or {}).get(name)
    return x.get("id") if isinstance(x,dict) else x
def state(env,key):
    v=env.get(key)
    if v is None:return "missing"
    if v.get("type")!="plain_text":return "opaque"
    return "enabled" if v.get("value")=="true" else "disabled" if v.get("value")=="false" else "configured"
def inspect_project(project):
    prod=project.get("deployment_configs",{}).get("production",{})
    preview=project.get("deployment_configs",{}).get("preview",{})
    env=prod.get("env_vars") or {}
    sandbox=binding(prod,"PAYFAST_SANDBOX_DB")
    primary=binding(prod,"DB")
    distinct=bool(sandbox and primary and sandbox!=primary and sandbox!=binding(preview,"DB"))
    match=distinct and sandbox==STAGING_ID
    dep=project.get("canonical_deployment") or {}
    meta=(dep.get("deployment_trigger") or {}).get("metadata") or {}
    commit=meta.get("commit_hash","")
    return {"production_main":project.get("production_branch")=="main" and meta.get("branch")=="main",
            "deployment_success":(dep.get("latest_stage") or {}).get("status")=="success",
            "deployment_commit":commit if re.fullmatch(r"[a-fA-F0-9]{40}",commit) else "unverified",
            "sandbox_binding_distinct":distinct,"sandbox_binding_matches_reviewed_staging":match,
            "trial_flags":{k:state(env,k) for k in TRIAL_FLAGS},
            "live_flags":{k:state(env,k) for k in LIVE_FLAGS},
            "existing_sandbox_isolation":state(env,"PAYFAST_SANDBOX_ISOLATED_DB_ENABLED"),
            "member_auth":state(env,"MEMBER_AUTH_ENABLED"),
            "required_configuration_present":{k:k in env for k in REQUIRED}}
def expected_schema():
    # Build exactly the committed schema in fresh SQLite. Compare normalized
    # stored DDL for every table, explicit index and trigger, not customer data.
    db=sqlite3.connect(":memory:")
    try:
        for filename in FILES:db.executescript((ROOT/filename).read_text())
        rows=db.execute("SELECT type,name,sql FROM sqlite_schema WHERE name LIKE 'kin_sandbox_trial_%' OR name LIKE 'kin_trial_%'").fetchall()
        return {name:(kind,normalize(ddl)) for kind,name,ddl in rows if ddl}
    finally:db.close()
def normalize(s):
    return re.sub(r"\s+"," ",s.strip()).lower()
def compare_schema(rows):
    expected=expected_schema()
    actual={r["name"]:(r["type"],normalize(r["sql"])) for r in rows if isinstance(r.get("sql"),str)}
    return {"expected_objects":len(expected),"present_exact":sum(actual.get(k)==v for k,v in expected.items()),
            "missing":sorted(k for k in expected if k not in actual),
            "mismatched":sorted(k for k,v in expected.items() if k in actual and actual[k]!=v)}
def query_staging(account,token,sql):
    path="/d1/database/"+STAGING_ID+"/query"
    r=api(account,token,path,{"sql":sql})
    require(isinstance(r,list) and len(r)>0 and all(x.get("success") is True for x in r),"staging query failed")
    return r
def staging_audit(account,token):
    db=api(account,token,"/d1/database/"+STAGING_ID)
    require(db.get("name")==STAGING_NAME and db.get("uuid",db.get("id"))==STAGING_ID,"reviewed staging identity mismatch")
    rows=query_staging(account,token,"SELECT type,name,sql FROM sqlite_schema WHERE name LIKE 'kin_sandbox_trial_%' OR name LIKE 'kin_trial_%'")[0]["results"]
    return compare_schema(rows)
def main():
    mode=sys.argv[1] if len(sys.argv)>1 else ""
    if mode=="pages":
        p=api(os.environ.get("CF_ACCOUNT"),os.environ.get("CF_TOKEN"),"/pages/projects/"+PROJECT)
        report=inspect_project(p)
        print(json.dumps(report,indent=2))
        return
    if mode=="schema-pages-readonly":
        account=os.environ.get("CF_ACCOUNT");token=os.environ.get("CF_TOKEN")
        project=api(account,token,"/pages/projects/"+PROJECT)
        report=inspect_project(project)
        require(report["sandbox_binding_matches_reviewed_staging"],"reviewed sandbox binding mismatch")
        # No fallback to a different database, no write or provisioning authority.
        print(json.dumps(staging_audit(account,token),indent=2))
        return
    if mode=="schema-resource-readonly":
        # Reuse the existing protected KINDELORA D1-capable resource
        # environment only from reviewed main. This is not a permission
        # fallback for a caller, a public endpoint, or an arbitrary database.
        require(os.environ.get("GITHUB_REF")=="refs/heads/main" and os.environ.get("GITHUB_REPOSITORY")=="shaunoppel-byte/Kindelora-Platform","protected main only")
        account=os.environ.get("CF_ACCOUNT");token=os.environ.get("STAGING_TOKEN")
        project=api(account,os.environ.get("CF_TOKEN"),"/pages/projects/"+PROJECT)
        report=inspect_project(project)
        require(report["production_main"] and report["deployment_success"] and report["sandbox_binding_matches_reviewed_staging"],"reviewed sandbox binding mismatch")
        print(json.dumps(report,indent=2))
        print(json.dumps(staging_audit(account,token),indent=2))
        return
    account=os.environ.get("STAGING_ACCOUNT");token=os.environ.get("STAGING_TOKEN")
    if mode=="schema":
        print(json.dumps(staging_audit(account,token),indent=2))
        return
    require(mode=="provision","invalid operation")
    require(os.environ.get("GITHUB_REF")=="refs/heads/main" and os.environ.get("GITHUB_REPOSITORY")=="shaunoppel-byte/Kindelora-Platform","protected main only")
    require(os.environ.get("CONFIRM")=="APPROVED_ISOLATED_TRIAL_SCHEMA_BACKUP_AND_FREE_CAPACITY_VERIFIED","explicit backup and capacity confirmation required")
    # Use the independent Pages diagnostics token and the already scoped
    # staging token. Never infer physical separation from JS binding identity.
    p=api(os.environ.get("CF_ACCOUNT"),os.environ.get("CF_TOKEN"),"/pages/projects/"+PROJECT)
    report=inspect_project(p)
    require(report["production_main"] and report["deployment_success"] and report["deployment_commit"]==os.environ.get("GITHUB_SHA"),"exact main deployment not verified")
    require(report["sandbox_binding_matches_reviewed_staging"],"sandbox binding not the reviewed isolated staging DB")
    require(account==os.environ.get("CF_ACCOUNT"),"staging and Pages account mismatch")
    require(report["trial_flags"]["PAYFAST_TRIAL_SANDBOX_HOSTED_ENABLED"] in ("missing","disabled"),"hosted test must be disabled before migration")
    before=staging_audit(account,token)
    require(not before["mismatched"],"existing trial schema conflict")
    if before["missing"]:
        # Existing SQL is additive CREATE IF NOT EXISTS only. Never run a
        # production migration or SQL supplied through workflow inputs.
        for filename in FILES:
            script=(ROOT/filename).read_text()
            query_staging(account,token,script)
    after=staging_audit(account,token)
    require(not after["missing"] and not after["mismatched"],"schema readback incomplete")
    current_project=api(os.environ.get("CF_ACCOUNT"),os.environ.get("CF_TOKEN"),"/pages/projects/"+PROJECT)
    require(inspect_project(current_project)==report and current_project.get("deployment_configs")==p.get("deployment_configs"),"Pages configuration or canonical deployment changed during migration")
    print(json.dumps(after,indent=2))
    print("PASS: reviewed isolated sandbox trial schema provisioned; no live configuration changed")
if __name__=="__main__":
    try:main()
    except Blocked as e:sys.exit("BLOCKED: "+str(e))
    except Exception:sys.exit("BLOCKED: trial deployment audit incomplete; raw details suppressed")
