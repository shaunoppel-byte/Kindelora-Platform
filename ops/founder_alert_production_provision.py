"""Operator-authorized additive GP-24 schema only. Never seeds events or sends mail."""
import os, sys, json
from plus_trial_release_preflight import api, require, Blocked, PROJECT, ROOT
from plus_trial_production_prepare import query
from founder_alert_production_readonly import FILES, inspect, compare

CONFIRM="APPROVED_GP24_SCHEMA_ONLY_BACKUP_AND_FREE_CAPACITY_VERIFIED"

def provision(project, physical, execute, sha, confirmation):
    require(confirmation==CONFIRM,"explicit backup and capacity confirmation required")
    before=project(); db,report=inspect(before,sha)
    require(physical(db),"physical production database identity mismatch")
    def audit():
        return compare(execute(db,"SELECT type,name,sql FROM sqlite_schema WHERE name LIKE 'founder_%'")[0]["results"])
    def unchanged():
        current=project()
        require(current.get("deployment_configs")==before.get("deployment_configs") and current.get("canonical_deployment")==before.get("canonical_deployment"),"concurrent configuration/deployment change")
        require(physical(db),"database identity changed")
    old=audit()
    require(not old["mismatched"],"existing notification schema conflict")
    unchanged()
    if old["missing"]:
        for filename in FILES:
            unchanged()
            execute(db,(ROOT/filename).read_text())
    new=audit()
    require(not new["missing"] and not new["mismatched"] and new["exact"]==new["expected_objects"],"notification schema readback incomplete")
    unchanged()
    return {"before":old,"after":new,"notification_flags":report["release_flags"]}

def main():
    require(os.environ.get("GITHUB_REF")=="refs/heads/main" and os.environ.get("GITHUB_REPOSITORY")=="shaunoppel-byte/Kindelora-Platform" and os.environ.get("GITHUB_EVENT_NAME")=="workflow_dispatch","manual protected main only")
    account=os.environ.get("CF_ACCOUNT"); pages=os.environ.get("CF_TOKEN"); token=os.environ.get("D1_TOKEN")
    def project():return api(account,pages,"/pages/projects/"+PROJECT)
    def physical(db):
        meta=api(account,token,"/d1/database/"+db)
        return meta.get("uuid",meta.get("id"))==db
    result=provision(project,physical,lambda db,sql:query(account,token,db,sql),os.environ.get("GITHUB_SHA"),os.environ.get("CONFIRM"))
    print(json.dumps(result,indent=2))
    print("PASS: additive notification schema installed and verified; no checkpoint seed, configuration change or email")
if __name__=="__main__":
    try:main()
    except Blocked as e:sys.exit("BLOCKED: "+str(e))
    except Exception:sys.exit("BLOCKED: GP-24 schema operation incomplete; audit before retry")
