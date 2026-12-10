"""GP-24 protected read-only production D1 audit. No SQL writes or email calls."""
import json, os, re, sqlite3, sys
from plus_trial_release_preflight import api, binding, state, require, Blocked, PROJECT, ROOT, normalize
from plus_trial_production_prepare import query

FILES=("founder-subscriber-alerts-schema.sql","founder-alert-checkpoint-schema.sql","founder-alert-replay-schema.sql")
FLAGS=("FOUNDER_ALERT_SCHEDULER_RELEASE_APPROVED","FOUNDER_ALERT_RUNNER_ENABLED","FOUNDER_ALERTS_ENABLED","FOUNDER_ALERT_HISTORY_REPLAY_ENABLED")
CONFIG=("FOUNDER_ALERT_TO","FOUNDER_ALERT_FROM","FOUNDER_ALERT_OWNER_MEMBER_ID","FOUNDER_ALERT_EXCLUDED_MEMBER_IDS_JSON","RESEND_API_KEY","FOUNDER_ALERTS_DAILY_LIMIT")
IDENTITY=("FOUNDER_ALERT_EMAIL_IDENTITY_VERIFIED","FOUNDER_ALERTS_FREE_QUOTA_VERIFIED")
def expected():
    with sqlite3.connect(":memory:") as db:
        for f in FILES: db.executescript((ROOT/f).read_text())
        return {name:(kind,normalize(ddl)) for kind,name,ddl in db.execute("SELECT type,name,sql FROM sqlite_schema WHERE name LIKE 'founder_%'") if ddl}
def compare(rows):
    want=expected()
    actual={r["name"]:(r["type"],normalize(r["sql"])) for r in rows if isinstance(r.get("sql"),str)}
    return {"expected_objects":len(want),"exact":sum(actual.get(k)==v for k,v in want.items()),"missing":sorted(set(want)-set(actual)),"mismatched":sorted(k for k in want if k in actual and want[k]!=actual[k])}
def inspect(project,sha):
    prod=project.get("deployment_configs",{}).get("production",{})
    preview=project.get("deployment_configs",{}).get("preview",{})
    db=binding(prod,"DB")
    require(isinstance(db,str) and bool(re.fullmatch(r"[a-fA-F0-9-]{36}",db)) and binding(prod,"PAYFAST_SANDBOX_DB") and binding(preview,"DB") and db!=binding(prod,"PAYFAST_SANDBOX_DB") and db!=binding(preview,"DB"),"production D1 identity not isolated")
    dep=project.get("canonical_deployment") or {};meta=(dep.get("deployment_trigger") or {}).get("metadata") or {}
    require(project.get("production_branch")=="main" and meta.get("branch")=="main" and meta.get("commit_hash")==sha and (dep.get("latest_stage") or {}).get("status")=="success","exact reviewed main deployment unavailable")
    env=prod.get("env_vars") or {}
    require(all(state(env,k) in ("missing","disabled") for k in FLAGS),"notification release not disabled; stop for operator review")
    return db,{"release_flags":{k:state(env,k) for k in FLAGS},"identity_attestations":{k:state(env,k) for k in IDENTITY},"configuration_present":{k:k in env for k in CONFIG},"brand_matches":(env.get("FOUNDER_ALERT_BRAND") or {}).get("value")=="KIN"}
def main():
    require(os.environ.get("GITHUB_REF")=="refs/heads/main" and os.environ.get("GITHUB_REPOSITORY")=="shaunoppel-byte/Kindelora-Platform" and os.environ.get("GITHUB_EVENT_NAME") in ("push","workflow_dispatch"),"protected main only")
    account=os.environ.get("CF_ACCOUNT");pages=os.environ.get("CF_TOKEN");token=os.environ.get("D1_TOKEN")
    def project():return api(account,pages,"/pages/projects/"+PROJECT)
    p=project(); db,report=inspect(p,os.environ.get("GITHUB_SHA"))
    meta=api(account,token,"/d1/database/"+db)
    require(meta.get("uuid",meta.get("id"))==db,"physical production database identity mismatch")
    # Compile exact application SELECTs against live D1 without reading customer rows.
    text=(ROOT.parent/"functions/_lib/founder-subscriber-alerts.mjs").read_text()
    def literal(name):
        m=re.search(r'const '+name+r'\s*=\s*(?:paidSql\+)?"([^"\n]+)";',text)
        require(m is not None,"source query contract changed")
        return m.group(1)
    paid=literal("paidSql")
    sources={"initial":paid+literal("initialSql"),"conversion":paid+literal("conversionSql"),"trial":literal("trialSql")}
    compiled={}
    for name,q in sources.items():
        require(q.startswith("SELECT ") and ";" not in q,"non-read-only source query")
        args=["'audit_fixture'", "0","0"] if name=="trial" else ["'audit_fixture'","'1970-01-01T00:00:00.000Z'","'1970-01-01T00:00:00.000Z'","'1970-01-01T00:00:00.000Z'"]
        require(q.count("?")==len(args) and q.endswith("LIMIT 501"),"source bind contract changed")
        for value in args:q=q.replace("?",value,1)
        try:
            r=query(account,token,db,q.removesuffix("LIMIT 501")+"LIMIT 0")
            compiled[name]=len(r)==1 and r[0].get("results")==[]
        except Blocked:compiled[name]=False
    rows=query(account,token,db,"SELECT type,name,sql FROM sqlite_schema WHERE name LIKE 'founder_%'")[0]["results"]
    report["source_query_compiles"]=compiled;report["schema"]=compare(rows)
    require(project().get("deployment_configs")==p.get("deployment_configs") and project().get("canonical_deployment")==p.get("canonical_deployment"),"concurrent configuration/deployment change")
    print(json.dumps(report,indent=2))
    print("READ-ONLY GP-24 AUDIT COMPLETE; no schema, flags, payment or email changed")
if __name__=="__main__":
    try:main()
    except Blocked as e:sys.exit("BLOCKED: "+str(e))
    except Exception:sys.exit("BLOCKED: GP-24 production audit incomplete; raw details suppressed")
