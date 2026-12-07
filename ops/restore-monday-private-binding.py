"""Restore only the previously designated private Monday R2 binding, then redeploy.
No object writes, release approval, billing or credential changes."""
import copy,json,os,re,sys,time,urllib.request,urllib.error
from plus_trial_release_preflight import api,require,Blocked,NoRedirect,PROJECT
from plus_trial_sandbox_configure import deployment_ok,public_json,public_regression,UUID
PATH="/pages/projects/"+PROJECT
NAME="PRIVATE_MONDAY_MEDIA"
BUCKET="kindelora-monday-private"
def expected(config):
    out=copy.deepcopy(config)
    bindings=out["production"].setdefault("r2_buckets",{})
    require(isinstance(bindings,dict),"invalid binding map")
    require(NAME not in bindings or bindings[NAME]=={"name":BUCKET},"conflicting Monday binding")
    bindings[NAME]={"name":BUCKET}
    return out
def main():
    require(os.environ.get("GITHUB_REPOSITORY")=="shaunoppel-byte/Kindelora-Platform" and os.environ.get("GITHUB_REF")=="refs/heads/main" and os.environ.get("GITHUB_EVENT_NAME")=="push","reviewed main push only")
    account=os.environ.get("CF_ACCOUNT","");read=os.environ.get("CF_TOKEN","");pages=os.environ.get("PAGES_TOKEN","");resource=os.environ.get("RESOURCE_TOKEN","");gh=os.environ.get("GH_TOKEN","");sha=os.environ.get("GITHUB_SHA","")
    require(re.fullmatch(r"[a-fA-F0-9]{32}",account) and re.fullmatch(r"[a-f0-9]{40}",sha) and all((read,pages,resource,gh)),"scoped credentials unavailable")
    opener=urllib.request.build_opener(NoRedirect())
    def edit(path,method,body=None):
        req=urllib.request.Request("https://api.cloudflare.com/client/v4/accounts/"+account+path,method=method,data=json.dumps(body).encode() if body is not None else None,headers={"Authorization":"Bearer "+pages,"Content-Type":"application/json","User-Agent":"KINDELORA-Monday-repair/1"})
        try:
            with opener.open(req,timeout=30) as resp:r=json.load(resp)
        except urllib.error.HTTPError as e:raise Blocked("Cloudflare edit HTTP "+str(e.code)) from None
        except Exception:raise Blocked("Cloudflare edit unconfirmed") from None
        require(r.get("success") is True,"Cloudflare edit rejected")
        return r["result"]
    def project():return api(account,read,PATH)
    def main_sha():
        req=urllib.request.Request("https://api.github.com/repos/shaunoppel-byte/Kindelora-Platform/branches/main",headers={"Authorization":"Bearer "+gh,"Accept":"application/vnd.github+json","User-Agent":"KINDELORA-Monday-repair/1"})
        try:
            with opener.open(req,timeout=20) as r:return json.load(r)["commit"]["sha"]
        except Exception:raise Blocked("current main verification unavailable") from None
    def privacy():
        path="/r2/buckets/"+BUCKET
        b=api(account,resource,path)
        require(b.get("name")==BUCKET and b.get("storage_class")=="Standard","existing Monday bucket identity not verified")
        require(api(account,resource,path+"/domains/managed").get("enabled") is False and api(account,resource,path+"/domains/custom").get("domains")==[],"Monday bucket privacy not verified")
    require(main_sha()==sha,"main changed before repair")
    for _ in range(36):
        p=project()
        if deployment_ok(p.get("canonical_deployment") or {},sha):break
        time.sleep(5)
    else:raise Blocked("exact canonical main deployment unavailable")
    before=p["deployment_configs"];original=p["canonical_deployment"]
    target=expected(before)
    preview=(before.get("preview") or {}).get("r2_buckets") or {}
    require(not any(isinstance(v,dict) and v.get("name")==BUCKET for v in preview.values()),"production Monday storage must not be shared with preview")
    privacy()
    baseline=public_regression(public_json)
    require(main_sha()==sha and project()["deployment_configs"]==before and project()["canonical_deployment"]["id"]==original["id"],"concurrent configuration or deployment change")
    if target==before:
        print("PASS existing production binding already configured; no write performed. Runtime and media verification remain outstanding.")
        return
    # Send the complete existing production R2 map plus one entry, never send env_vars or DB bindings.
    edit(PATH,"PATCH",{"deployment_configs":{"production":{"r2_buckets":target["production"]["r2_buckets"]}}})
    require(project()["deployment_configs"]==target,"binding readback or unrelated configuration drift; operator review required")
    print("PASS existing private Monday bucket bound; unrelated configuration unchanged",flush=True)
    require(main_sha()==sha and project()["canonical_deployment"]["id"]==original["id"],"main or canonical deployment changed; binding saved, inspect before redeploy")
    dep=edit(PATH+"/deployments/"+original["id"]+"/retry","POST")
    did=dep.get("id","")
    require(re.fullmatch(UUID,did) and did!=original["id"] and dep.get("environment")=="production","unexpected retry result; inspect before retrying")
    for _ in range(60):
        d=api(account,read,PATH+"/deployments/"+did)
        require(d.get("id")==did and d.get("environment")=="production","deployment identity mismatch")
        require((d.get("latest_stage") or {}).get("status") not in ("failure","canceled","cancelled","skipped"),"redeployment failed; inspect before retrying")
        if deployment_ok(d,sha):break
        time.sleep(5)
    else:raise Blocked("redeployment timed out; inspect before retrying")
    for _ in range(18):
        final=project()
        if final.get("canonical_deployment",{}).get("id")==did:break
        time.sleep(5)
    else:raise Blocked("canonical redeployment not confirmed")
    privacy()
    require(final["deployment_configs"]==target and main_sha()==sha and public_regression(public_json)==baseline,"production regression; operator review required")
    print("PASS exact production redeployment and public commercial readiness unchanged; content publication and subscriber access not yet verified")
if __name__=="__main__":
    try:main()
    except Blocked as e:sys.exit("BLOCKED: "+str(e))
    except Exception:sys.exit("BLOCKED: binding repair incomplete; inspect configuration before retry; details suppressed")
