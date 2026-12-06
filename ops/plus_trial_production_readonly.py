"""Read-only production trial release audit. No SQL writes or flag mutations."""
import json, os, re, sqlite3, sys
from plus_trial_release_preflight import api, binding, state, require, Blocked, normalize, PROJECT, ROOT

FILES=("plus-trial-schema.sql","plus-trial-live-provider-schema.sql","plus-trial-finance-schema.sql",
       "plus-trial-live-cancellation-schema.sql","plus-trial-live-first-receipt-schema.sql",
       "plus-trial-live-conversion-schema.sql","plus-trial-live-checkout-schema.sql")
FLAGS=("KINDELORA_LIVE_TRIAL_CHECKOUT_RELEASE_APPROVED","KINDELORA_LIVE_TRIAL_ACCESS_RELEASE_APPROVED",
       "PAYFAST_TRIAL_LIVE_DB_IDENTITY_VERIFIED","PAYFAST_TRIAL_LIVE_ITN_ENABLED",
       "PAYFAST_TRIAL_LIVE_SCHEDULE_VERIFICATION_ENABLED","PAYFAST_TRIAL_LIVE_CANCELLATION_ENABLED",
       "PAYFAST_TRIAL_LIVE_RECONCILIATION_ENABLED","PAYFAST_TRIAL_LIVE_PAYMENT_HISTORY_ENABLED",
       "PAYFAST_TRIAL_LIVE_CONVERSION_ENABLED","PAYFAST_TRIAL_LIVE_NATIVE_D1_VERIFIED",
       "PAYFAST_TRIAL_LIVE_PROVIDER_E2E_VERIFIED","PAYFAST_TRIAL_LIVE_RENEWAL_ROUTING_VERIFIED",
       "PAYFAST_TRIAL_LIVE_PRICE_APPROVED","PAYFAST_TRIAL_LIVE_FREE_CAPACITY_VERIFIED",
       "PAYFAST_TRIAL_LIVE_PERIODIC_RECONCILIATION_VERIFIED","PAYFAST_TRIAL_LIVE_CUSTOMER_MANAGEMENT_VERIFIED",
       "PAYFAST_TRIAL_LIVE_IMMEDIATE_CHECKOUT_GUARD_VERIFIED")
def expected():
    db=sqlite3.connect(":memory:")
    try:
        # Only required trigger target tables; never reproduce production data.
        db.executescript("CREATE TABLE members(id TEXT PRIMARY KEY); CREATE TABLE plus_orders(id TEXT PRIMARY KEY,brand TEXT,customer_id TEXT);")
        for f in FILES: db.executescript((ROOT/f).read_text())
        return {name:(kind,normalize(ddl)) for kind,name,ddl in db.execute("SELECT type,name,sql FROM sqlite_schema WHERE name LIKE 'plus_trial_%'") if ddl}
    finally: db.close()
def compare(rows):
    want=expected()
    actual={r["name"]:(r["type"],normalize(r["sql"])) for r in rows if isinstance(r.get("sql"),str)}
    return {"expected_objects":len(want),"exact":sum(actual.get(k)==v for k,v in want.items()),
            "missing":sorted(set(want)-set(actual)),"mismatched":sorted(k for k in want if k in actual and want[k]!=actual[k])}
def main():
    require(os.environ.get("GITHUB_REF")=="refs/heads/main" and os.environ.get("GITHUB_REPOSITORY")=="shaunoppel-byte/Kindelora-Platform","protected main only")
    account=os.environ.get("CF_ACCOUNT")
    p=api(account,os.environ.get("CF_TOKEN"),"/pages/projects/"+PROJECT)
    prod=p.get("deployment_configs",{}).get("production",{})
    preview=p.get("deployment_configs",{}).get("preview",{})
    dbid=binding(prod,"DB")
    require(isinstance(dbid,str) and bool(re.fullmatch(r"[a-fA-F0-9-]{36}",dbid)) and dbid!=binding(prod,"PAYFAST_SANDBOX_DB") and dbid!=binding(preview,"DB"),"production D1 identity not isolated")
    env=prod.get("env_vars") or {}
    d=p.get("canonical_deployment") or {}
    sha=(d.get("deployment_trigger") or {}).get("metadata",{}).get("commit_hash","")
    report={"canonical_deployment_success":(d.get("latest_stage") or {}).get("status")=="success",
            "canonical_matches_workflow_commit":sha==os.environ.get("GITHUB_SHA"),
            "flags":{k:state(env,k) for k in FLAGS},
            "vault_present":"PAYFAST_TRIAL_LIVE_VAULT_KEY" in env,
            "history_timezone_attested":(env.get("PAYFAST_TRIAL_LIVE_HISTORY_TIMEZONE_VERIFIED") or {}).get("value")=="Africa/Johannesburg"}
    print(json.dumps(report,indent=2))
    token=os.environ.get("D1_TOKEN")
    meta=api(account,token,"/d1/database/"+dbid)
    require(meta.get("uuid",meta.get("id"))==dbid,"production database identity mismatch")
    rows=api(account,token,"/d1/database/"+dbid+"/query",{"sql":"SELECT type,name,sql FROM sqlite_schema WHERE name LIKE 'plus_trial_%'"})
    require(isinstance(rows,list) and len(rows)==1 and rows[0].get("success") is True,"schema audit unavailable")
    result=compare(rows[0]["results"])
    print(json.dumps(result,indent=2))
    # Missing objects/flags are the point of an audit, not a release approval.
    print("READ-ONLY AUDIT COMPLETE; no trial schema or release flag changed")
if __name__=="__main__":
    try: main()
    except Blocked as e:sys.exit("BLOCKED: "+str(e))
    except Exception:sys.exit("BLOCKED: production audit incomplete; raw details suppressed")
