"""GP-24 explicit, repeatable checkpoint initialization; no email or payment writes."""
import datetime as dt, os, re, sys, json
from plus_trial_release_preflight import api, require, Blocked, PROJECT
from plus_trial_production_prepare import query
from founder_alert_production_readonly import inspect, compare

SOURCES=("initial","conversion","trial")
CONFIRM="APPROVED_GP24_INITIALIZE_CHECKPOINTS_ONLY"
NORMAL="founder_alert_scan_checkpoint"
REPLAY="founder_alert_replay_checkpoint"
def parse_cutover(value, now):
    require(isinstance(value,str) and re.fullmatch(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z",value),"explicit UTC cutover required")
    try: stamp=dt.datetime.strptime(value,"%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=dt.timezone.utc)
    except ValueError:raise Blocked("invalid UTC cutover") from None
    ms=int(stamp.timestamp())*1000
    require(now-31*86400000<=ms<=now,"cutover must be in past 31 days, not future")
    return ms
def initialize(project,physical,execute,sha,confirmation,cutover,now):
    require(confirmation==CONFIRM,"explicit checkpoint approval required")
    cut=parse_cutover(cutover,now)
    p=project(); db,report=inspect(p,sha)
    require(physical(db),"physical production database identity mismatch")
    def rows(sql):
        r=execute(db,sql)
        require(len(r)==1 and isinstance(r[0].get("results"),list),"checkpoint read unavailable")
        return r[0]["results"]
    def unchanged():
        current=project()
        require(current.get("deployment_configs")==p.get("deployment_configs") and current.get("canonical_deployment")==p.get("canonical_deployment") and physical(db),"concurrent configuration/deployment or database change")
    schema=compare(rows("SELECT type,name,sql FROM sqlite_schema WHERE name LIKE 'founder_%'"))
    require(schema["exact"]==schema["expected_objects"] and not schema["missing"] and not schema["mismatched"],"notification schema not exact")
    def read():
        return (rows("SELECT source,cutover_ms,next_ms,updated_ms FROM "+NORMAL),rows("SELECT source,cutover_ms,next_ms,horizon_ms,generation,updated_ms FROM "+REPLAY))
    def verify(pair):
        for i,rs in enumerate(pair):
            require(len(rs)<=3 and len({r.get("source") for r in rs})==len(rs),"invalid checkpoint rows")
            for r in rs:
                require(r.get("source") in SOURCES and r.get("cutover_ms")==cut and r.get("next_ms")==cut and r.get("updated_ms")==cut and (i==0 or (r.get("horizon_ms")==cut and r.get("generation")==0)),"existing checkpoint differs or has advanced; no reset permitted")
        counts=rows("SELECT COUNT(*) AS n FROM founder_subscriber_alert_outbox")
        require(counts==[{"n":0}],"outbox not empty; initialization prohibited")
    before=read();verify(before);unchanged()
    # Fixed allowlist and validated integer; no caller-supplied SQL. A partial
    # installation can only be resumed using the exact same initial cutover.
    for i,table in enumerate((NORMAL,REPLAY)):
        current=read();verify(current);unchanged()
        missing=[s for s in SOURCES if s not in {r["source"] for r in current[i]}]
        if missing:
            cols="source,cutover_ms,next_ms,updated_ms" if i==0 else "source,cutover_ms,next_ms,horizon_ms,generation,updated_ms"
            values=",".join("('%s',%d,%d,%d)"%(s,cut,cut,cut) if i==0 else "('%s',%d,%d,%d,0,%d)"%(s,cut,cut,cut,cut) for s in missing)
            execute(db,"INSERT INTO "+table+"("+cols+") VALUES "+values+" ON CONFLICT(source) DO NOTHING")
    after=read();verify(after);unchanged()
    require(all(len(rs)==3 for rs in after),"checkpoint readback incomplete")
    return {"cutoverUTC":cutover,"normalCheckpoints":3,"replayCheckpoints":3,"outboxEvents":0,"notificationFlags":report["release_flags"]}
def main():
    require(os.environ.get("GITHUB_REF")=="refs/heads/main" and os.environ.get("GITHUB_REPOSITORY")=="shaunoppel-byte/Kindelora-Platform" and os.environ.get("GITHUB_EVENT_NAME")=="workflow_dispatch","manual protected main only")
    account=os.environ.get("CF_ACCOUNT");pages=os.environ.get("CF_TOKEN");token=os.environ.get("D1_TOKEN")
    def project():return api(account,pages,"/pages/projects/"+PROJECT)
    def physical(db):
        meta=api(account,token,"/d1/database/"+db)
        return meta.get("uuid",meta.get("id"))==db
    r=initialize(project,physical,lambda db,sql:query(account,token,db,sql),os.environ.get("GITHUB_SHA"),os.environ.get("CONFIRM"),os.environ.get("CUTOVER_UTC"),int(dt.datetime.now(dt.timezone.utc).timestamp()*1000))
    print(json.dumps(r,indent=2))
    print("PASS: six initial notification checkpoints verified; no email, commercial writes or activation")
if __name__=="__main__":
    try:main()
    except Blocked as e:sys.exit("BLOCKED: "+str(e))
    except Exception:sys.exit("BLOCKED: initialization incomplete; audit before retry with identical cutover")
