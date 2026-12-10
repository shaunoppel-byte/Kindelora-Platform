"""Read-only GP-24 current capacity and recovery evidence; never restores or provisions."""
import datetime as dt, json, os, re, sys, urllib.parse
from plus_trial_release_preflight import api, require, Blocked, PROJECT
from founder_alert_production_readonly import inspect
# Reserve a conservative 1 MB for empty notification DDL; not future operating quota.
RESERVE=1000000
def integer(n):return type(n) is int and n>=0
def inventory(rows,db):
    require(isinstance(rows,list) and 0<len(rows)<1000,"database inventory missing or truncated")
    require(all(isinstance(x,dict) and isinstance(x.get("uuid"),str) and integer(x.get("file_size")) for x in rows),"database size unavailable")
    require(len({x["uuid"] for x in rows})==len(rows),"duplicate database identity")
    matched=[x for x in rows if x["uuid"]==db]
    require(len(matched)==1,"production database absent from inventory")
    total=sum(x["file_size"] for x in rows); size=matched[0]["file_size"]
    return {"visibleDatabaseCount":len(rows),"visibleAccountStorageBytes":total,"productionStorageBytes":size,"reservedDDLBytes":RESERVE,"indicativeStorageWithinFreeLimits":total+RESERVE<=5000000000 and size+RESERVE<=500000000}
def usage(rows):
    require(isinstance(rows,list) and 0<len(rows)<1000,"daily usage unavailable or truncated")
    require(all(isinstance(x,dict) and isinstance(x.get("database_id"),str) and integer(x.get("rows_read")) and integer(x.get("rows_written")) for x in rows),"row metrics unavailable")
    require(len({x["database_id"] for x in rows})==len(rows),"duplicate usage identity")
    reads=sum(x["rows_read"] for x in rows); writes=sum(x["rows_written"] for x in rows)
    return {"observedRowsReadToday":reads,"observedRowsWrittenToday":writes,"indicativeDailyHeadroom":reads+10000<=5000000 and writes+1000<=100000}
def recovery(value):
    require(isinstance(value,dict) and isinstance(value.get("bookmark"),str) and 8<=len(value["bookmark"])<=512 and not any(c.isspace() for c in value["bookmark"]),"recovery bookmark unavailable")
    return True
def main():
    require(os.environ.get("GITHUB_REF")=="refs/heads/main" and os.environ.get("GITHUB_REPOSITORY")=="shaunoppel-byte/Kindelora-Platform" and os.environ.get("GITHUB_EVENT_NAME") in ("push","workflow_dispatch"),"protected main only")
    account=os.environ.get("CF_ACCOUNT");pages=os.environ.get("CF_TOKEN");token=os.environ.get("D1_TOKEN")
    def project():return api(account,pages,"/pages/projects/"+PROJECT)
    p=project(); db,_=inspect(p,os.environ.get("GITHUB_SHA"))
    meta=api(account,token,"/d1/database/"+db)
    require(meta.get("uuid",meta.get("id"))==db,"physical database identity mismatch")
    now=dt.datetime.now(dt.timezone.utc).replace(microsecond=0)
    stamp=lambda x:x.isoformat().replace("+00:00","Z")
    start=now.replace(hour=0,minute=0,second=0)
    report={"observedAtUTC":stamp(now),"storage":None,"dailyUsage":None,"recoveryBookmarkAvailable":False,"automaticInstallationAuthorized":False}
    try:report["storage"]=inventory(api(account,token,"/d1/database?per_page=1000&page=1"),db)
    except Blocked:pass
    try:
        args=urllib.parse.urlencode({"since":stamp(start),"until":stamp(now),"limit":1000,"order_by":"rows_read"})
        report["dailyUsage"]=usage(api(account,token,"/d1/insights/databases?"+args))
    except Blocked:pass
    try:report["recoveryBookmarkAvailable"]=recovery(api(account,token,"/d1/database/"+db+"/time_travel/bookmark"))
    except Blocked:pass
    current=project()
    require(current.get("deployment_configs")==p.get("deployment_configs") and current.get("canonical_deployment")==p.get("canonical_deployment"),"concurrent configuration/deployment change")
    print(json.dumps(report,indent=2))
    print("READ-ONLY: account scope and analytics lag require review; bookmark existence is not a restore rehearsal. No database or billing change.")
    require(report["storage"] is not None and report["storage"]["indicativeStorageWithinFreeLimits"] and report["dailyUsage"] is not None and report["dailyUsage"]["indicativeDailyHeadroom"] and report["recoveryBookmarkAvailable"],"incomplete or insufficient capacity/recovery evidence")
if __name__=="__main__":
    try:main()
    except Blocked as e:sys.exit("BLOCKED: "+str(e))
    except Exception:sys.exit("BLOCKED: GP-24 capacity audit incomplete; raw details suppressed")
