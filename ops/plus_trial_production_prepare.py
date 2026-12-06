"""Protected additive live trial schema preparation; never enables billing."""
import json, os, re, sys, urllib.request, urllib.error
from plus_trial_release_preflight import api, binding, state, require, Blocked, PROJECT, ROOT, NoRedirect
from plus_trial_production_readonly import FILES, FLAGS, compare

def query(account,token,dbid,sql):
    r=api(account,token,"/d1/database/"+dbid+"/query",{"sql":sql})
    require(isinstance(r,list) and len(r)>0 and all(x.get("success") is True for x in r),"D1 operation failed")
    return r
def main():
    require(os.environ.get("GITHUB_REF")=="refs/heads/main" and os.environ.get("GITHUB_REPOSITORY")=="shaunoppel-byte/Kindelora-Platform","protected main only")
    require(os.environ.get("CONFIRM")=="APPROVED_LIVE_TRIAL_SCHEMA_ONLY_BACKUP_AND_FREE_CAPACITY_VERIFIED","explicit database backup and free capacity confirmation required")
    account=os.environ.get("CF_ACCOUNT"); token=os.environ.get("D1_TOKEN"); pages=os.environ.get("CF_TOKEN")
    def project():return api(account,pages,"/pages/projects/"+PROJECT)
    p=project();prod=p.get("deployment_configs",{}).get("production",{});preview=p.get("deployment_configs",{}).get("preview",{})
    dbid=binding(prod,"DB")
    require(isinstance(dbid,str) and bool(re.fullmatch(r"[a-fA-F0-9-]{36}",dbid)) and dbid!=binding(prod,"PAYFAST_SANDBOX_DB") and dbid!=binding(preview,"DB"),"production D1 identity not isolated")
    dep=p.get("canonical_deployment") or {};meta=(dep.get("deployment_trigger") or {}).get("metadata") or {}
    require(p.get("production_branch")=="main" and meta.get("branch")=="main" and meta.get("commit_hash")==os.environ.get("GITHUB_SHA") and (dep.get("latest_stage") or {}).get("status")=="success","exact reviewed main deployment required")
    env=prod.get("env_vars") or {}
    require(all(state(env,k) in ("missing","disabled") for k in FLAGS),"live trial release must remain disabled before provisioning")
    require(api(account,token,"/d1/database/"+dbid).get("uuid")==dbid,"physical production database identity mismatch")
    # Verify existing ledger tables without reading customer data.
    for table,columns in {
        "members":"id,disabled_at,email_verified_at,email_normalized",
        "plus_customers":"id,identity_subject",
        "plus_orders":"id,customer_id,brand,status,currency,amount_minor,payment_reference",
        "plus_order_quotes":"order_id,plan_id,settlement_zar_minor,fx_source,fx_rate_reference,quoted_at,expires_at,accepted_at,display_usd_minor",
        "plus_subscriptions":"id,customer_id,brand,status,current_period_end",
        "plus_payment_events":"id,order_id,provider,provider_event_reference,event_type",
        "plus_payment_reconciliations":"order_id,payment_reference,amount_minor,currency,verification_method",
        "plus_payfast_recurring_links":"initial_order_id,subscription_id,customer_id,plan_id,expected_zar_minor,provider_subscription_token"
    }.items():query(account,token,dbid,"SELECT "+columns+" FROM "+table+" LIMIT 0")
    def audit():
        return compare(query(account,token,dbid,"SELECT type,name,sql FROM sqlite_schema WHERE name LIKE 'plus_trial_%'")[0]["results"])
    before=audit();require(not before["mismatched"],"existing trial schema conflict")
    print(json.dumps({"before":before},indent=2))
    if before["missing"]:
        # All files are reviewed additive DDL. Keep the one trigger that
        # touches ordinary paid-order insertion dormant until separate review.
        # Checkout readiness requires that trigger, so no trial can start.
        for filename in FILES:
            script=(ROOT/filename).read_text()
            if filename=="plus-trial-live-checkout-schema.sql":
                marker="CREATE TRIGGER IF NOT EXISTS plus_trial_prevent_parallel_immediate_order"
                require(script.count(marker)==1,"parallel order guard contract changed")
                script=script.split(marker)[0]
            query(account,token,dbid,script)
    after=audit()
    require(not after["mismatched"] and set(after["missing"])<={"plus_trial_prevent_parallel_immediate_order"},"schema readback incomplete")
    current=project();require(current.get("deployment_configs")==p.get("deployment_configs") and current.get("canonical_deployment")==p.get("canonical_deployment"),"Pages configuration or deployment changed")
    print(json.dumps({"after":after},indent=2))
    print("PASS: additive production trial schema prepared; checkout remains disabled; existing paid-order trigger deliberately deferred")
if __name__=="__main__":
    try:main()
    except Blocked as e:sys.exit("BLOCKED: "+str(e))
    except Exception:sys.exit("BLOCKED: production schema preparation incomplete; raw details suppressed")
