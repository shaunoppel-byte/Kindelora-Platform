"""Production trial preparation only. No charges or customer checkout activation."""
import copy, json, os, re, secrets, sys, urllib.request, urllib.error
from plus_trial_release_preflight import api,binding,state,require,Blocked,ROOT,PROJECT,STAGING_ID,staging_audit,NoRedirect
from plus_trial_production_readonly import FLAGS,compare
from plus_trial_production_prepare import query
from plus_trial_sandbox_configure import deployment_ok,public_json,public_regression,ON,OFF
VAULT="PAYFAST_TRIAL_LIVE_VAULT_KEY"
IDENTITY="PAYFAST_TRIAL_LIVE_DB_IDENTITY_VERIFIED"
GUARD="plus_trial_prevent_parallel_immediate_order"
CONFIRM="APPROVED_LIVE_TRIAL_GUARD_AND_VAULT_ONLY"
KEYS={VAULT,IDENTITY}
def plan(config,secret_factory=secrets.token_hex):
    env=config["production"].get("env_vars") or {}
    require(all(env.get(k) in (None,OFF) for k in FLAGS if k!=IDENTITY),"billing and trial access flags must stay disabled")
    require(env.get(IDENTITY) in (None,OFF,ON),"unexpected identity flag")
    require(env.get("MEMBER_AUTH_ENABLED")==ON,"existing member authentication unavailable")
    for k in ("PAYFAST_LIVE_MERCHANT_ID","PAYFAST_LIVE_MERCHANT_KEY","PAYFAST_LIVE_PASSPHRASE","PAYFAST_LIVE_ALLOWED_CIDRS","MEMBER_AUTH_PEPPER","RESEND_API_KEY","REGISTRATION_FROM_EMAIL"):
        require(k in env,"existing commercial configuration missing: "+k)
    key=env.get(VAULT)
    require(key is None or key.get("type")=="secret_text","existing vault is not an encrypted secret")
    changes={}
    if env.get(IDENTITY)!=ON:changes[IDENTITY]=ON
    if key is None:changes[VAULT]={"type":"secret_text","value":secret_factory(32)}
    return changes
def other(config):
    c=copy.deepcopy(config);env=c["production"].setdefault("env_vars",{})
    for k in KEYS:env.pop(k,None)
    return c
def verify(before,after):
    require(other(before)==other(after),"unrelated Pages configuration changed")
    old=before["production"].get("env_vars") or {}
    new=after["production"].get("env_vars") or {}
    require(new.get(IDENTITY)==ON and new.get(VAULT,{}).get("type")=="secret_text","prepared secret or identity flag not read back")
    if old.get(VAULT):require(new[VAULT]==old[VAULT],"existing vault changed")
    require(all(new.get(k) in (None,OFF) for k in FLAGS if k!=IDENTITY),"unexpected release switch")
def guard_sql():
    s=(ROOT/"plus-trial-live-checkout-schema.sql").read_text()
    marker="CREATE TRIGGER IF NOT EXISTS "+GUARD
    require(s.count(marker)==1,"guard schema contract changed")
    ddl=marker+s.split(marker)[1]
    require(ddl.strip().endswith("END;"),"guard schema contract incomplete")
    return ddl
def sandbox_evidence(account,token,prod,preview):
    dbid=binding(prod,"PAYFAST_SANDBOX_DB")
    require(dbid==STAGING_ID and dbid!=binding(prod,"DB") and dbid!=binding(preview,"DB"),"sandbox isolation unavailable")
    a=staging_audit(account,token)
    require(not a["missing"] and not a["mismatched"],"sandbox schema unavailable")
    counts={}
    for name,sql in {
        "accepted_notices":"SELECT count(*) AS n FROM kin_sandbox_trial_notices WHERE provider_id IS NOT NULL",
        "verified_notice_receipts":"SELECT count(*) AS n FROM kin_sandbox_trial_notices WHERE delivered_ms IS NOT NULL",
        "hosted_handoffs":"SELECT count(*) AS n FROM kin_sandbox_trial_hosted_handoffs",
        "verified_zero_setup_references":"SELECT count(DISTINCT trial_reference) AS n FROM kin_sandbox_trial_provider_evidence WHERE classification='zero_setup_observed'",
        "stored_encrypted_mandates":"SELECT count(*) AS n FROM kin_sandbox_trial_token_vault",
        "provider_confirmed_cancellations":"SELECT count(*) AS n FROM kin_sandbox_trial_cancel_requests WHERE confirmed_ms IS NOT NULL"
    }.items():
        rows=query(account,token,dbid,sql)[0]["results"]
        require(len(rows)==1 and type(rows[0].get("n")) is int,"sandbox evidence query failed")
        counts[name]=rows[0]["n"]
    return counts
def main():
    require(os.environ.get("GITHUB_REF")=="refs/heads/main" and os.environ.get("GITHUB_REPOSITORY")=="shaunoppel-byte/Kindelora-Platform","protected main only")
    mode=sys.argv[1] if len(sys.argv)==2 else ""
    require(mode in ("audit","prepare"),"invalid operation")
    account=os.environ.get("CF_ACCOUNT");token=os.environ.get("D1_TOKEN");read_token=os.environ.get("CF_TOKEN")
    def project():return api(account,read_token,"/pages/projects/"+PROJECT)
    p=project();before=p["deployment_configs"];prod=before["production"];preview=before.get("preview",{})
    dbid=binding(prod,"DB")
    require(isinstance(dbid,str) and bool(re.fullmatch(r"[a-fA-F0-9-]{36}",dbid)) and dbid!=binding(prod,"PAYFAST_SANDBOX_DB") and dbid!=binding(preview,"DB"),"production D1 identity not isolated")
    meta=api(account,token,"/d1/database/"+dbid)
    require(meta.get("uuid",meta.get("id"))==dbid,"physical production database identity mismatch")
    def audit():return compare(query(account,token,dbid,"SELECT type,name,sql FROM sqlite_schema WHERE name LIKE 'plus_trial_%'")[0]["results"])
    a=audit()
    print(json.dumps({"production_schema":a,"sandbox_provider_evidence":sandbox_evidence(account,token,prod,preview)},indent=2))
    if mode=="audit":return
    require(os.environ.get("CONFIRM")==CONFIRM,"explicit protected schema and vault preparation required")
    require(p.get("production_branch")=="main" and deployment_ok(p.get("canonical_deployment") or {},os.environ.get("GITHUB_SHA")),"exact current main deployment required")
    changes=plan(before)
    require(not a["mismatched"] and set(a["missing"])<={GUARD},"production schema mismatch")
    # No existing trial may be affected by introducing the paid-order guard.
    count=query(account,token,dbid,"SELECT COUNT(*) AS n FROM plus_trial_reservations")[0]["results"]
    require(len(count)==1 and count[0].get("n")==0,"existing trial requires separate migration review")
    baseline=public_regression(public_json)
    require(public_json("/api/member/trial-live-checkout",200).get("trialAvailable") is False,"public trial gate unexpectedly enabled")
    require(project()["deployment_configs"]==before and project()["canonical_deployment"]["id"]==p["canonical_deployment"]["id"],"concurrent configuration/deployment changed")
    if GUARD in a["missing"]:
        query(account,token,dbid,guard_sql())
    after=audit()
    require(not after["missing"] and not after["mismatched"],"guard readback incomplete")
    # Compile an ordinary paid insert against actual D1 schema including guard,
    # without executing it or modifying existing commercial rows.
    query(account,token,dbid,"EXPLAIN INSERT INTO plus_orders(id,customer_id,brand,amount_minor,currency,status) VALUES ('trial_schema_compile_only','nonexistent','KIN',500,'ZAR','pending')")
    require(project()["deployment_configs"]==before,"concurrent configuration changed")
    if changes:
        pages=os.environ.get("PAGES_TOKEN")
        require(bool(pages),"Pages edit credential unavailable")
        req=urllib.request.Request("https://api.cloudflare.com/client/v4/accounts/"+account+"/pages/projects/"+PROJECT,method="PATCH",data=json.dumps({"deployment_configs":{"production":{"env_vars":changes}}}).encode(),headers={"Authorization":"Bearer "+pages,"Content-Type":"application/json","User-Agent":"KINDELORA-trial-preparation/1"})
        try:
            with urllib.request.build_opener(NoRedirect()).open(req,timeout=30) as resp: result=json.load(resp)
        except urllib.error.HTTPError as e:raise Blocked("Cloudflare configuration HTTP "+str(e.code)) from None
        except Exception:raise Blocked("configuration unconfirmed; audit before retry") from None
        require(result.get("success") is True,"configuration unconfirmed")
    final=project()
    verify(before,final["deployment_configs"])
    require(final["canonical_deployment"]["id"]==p["canonical_deployment"]["id"],"unexpected canonical deployment change")
    require(public_regression(public_json)==baseline,"existing commercial readiness changed")
    require(public_json("/api/member/trial-live-checkout",200).get("trialAvailable") is False,"public trial gate unexpectedly enabled")
    print(json.dumps({"production_schema":after,"vault_configured":True,"physical_db_identity_flag_configured":True,"customer_trial_live":False},indent=2))
    print("PASS: guard installed, encrypted vault configured, all payment/access release flags disabled; configuration not yet redeployed")
if __name__=="__main__":
    try:main()
    except Blocked as e:sys.exit("BLOCKED: "+str(e))
    except Exception:sys.exit("BLOCKED: preparation incomplete; audit before retry, raw details suppressed")
