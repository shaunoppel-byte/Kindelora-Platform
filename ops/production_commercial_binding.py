"""Read-only comparison of current Pages production DB configuration and independently audited D1 identity.
Only a run-scoped digest leaves either protected job; no IDs, credentials or customer rows logged.
"""
import hashlib,hmac,os,re,sys
from plus_trial_release_preflight import api,binding,require,Blocked,PROJECT
from plus_trial_sandbox_configure import deployment_ok
UUID=r"[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}"
def proof(account,db,run):
    account=(account or "").lower();db=(db or "").lower()
    require(bool(re.fullmatch(r"[a-f0-9]{32}",account) and re.fullmatch(UUID,db) and re.fullmatch(r"[0-9]+:[0-9]+",run)),"Invalid proof inputs")
    return hashlib.sha256(("KIN-D1-binding-v1:"+run+":"+account+":"+db).encode()).hexdigest()
def pages_db(project,sha):
    require(project.get("production_branch")=="main" and deployment_ok(project.get("canonical_deployment") or {},sha),"Exact main deployment unavailable")
    cfg=project["deployment_configs"];p=cfg["production"];v=cfg["preview"]
    primary=binding(p,"DB");preview=binding(v,"DB");sandbox=binding(p,"PAYFAST_SANDBOX_DB")
    require(bool(primary and preview and primary!=preview and (not sandbox or sandbox!=primary)),"Database isolation not verified")
    return primary
def equal(a,b):
    return bool(re.fullmatch(r"[a-f0-9]{64}",a or "") and re.fullmatch(r"[a-f0-9]{64}",b or "") and hmac.compare_digest(a,b))
def main():
    require(os.environ.get("GITHUB_REPOSITORY")=="shaunoppel-byte/Kindelora-Platform" and os.environ.get("GITHUB_REF")=="refs/heads/main","Protected main only")
    run=os.environ.get("GITHUB_RUN_ID","")+":"+os.environ.get("GITHUB_RUN_ATTEMPT","")
    mode=sys.argv[1]
    if mode=="compare":
        require(equal(os.environ.get("PAGES_PROOF"),os.environ.get("SCHEMA_PROOF")),"Production binding mismatch or proof unavailable")
        print("PASS: configured Pages production DB identity matches independently audited D1 account/database; no identifiers emitted")
        return
    if mode=="pages":
        account=os.environ.get("CF_ACCOUNT");p=api(account,os.environ.get("CF_TOKEN"),"/pages/projects/"+PROJECT)
        digest=proof(account,pages_db(p,os.environ.get("GITHUB_SHA")),run)
    elif mode=="schema":
        # Invoked only after existing independent D1 identity/schema/integrity audit succeeds.
        account=os.environ.get("ACCOUNT_ID");db=os.environ.get("PRODUCTION_ID");stage=os.environ.get("STAGING_ID")
        require(bool(db and stage and db.lower()!=stage.lower()),"Production and staging identity must differ")
        digest=proof(account,db,run)
    else: raise Blocked("Unsupported mode")
    with open(os.environ["GITHUB_OUTPUT"],"a") as out:out.write("identity_proof="+digest+"\n")
    print("PASS: run-scoped identity proof generated")
if __name__=="__main__":
    try: main()
    except Blocked as e:sys.exit("BLOCKED: "+str(e))
    except Exception:sys.exit("BLOCKED: binding evidence unavailable; raw details suppressed")
