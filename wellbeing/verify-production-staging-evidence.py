"""Verify the exact staging workflow run before any production transfer or activation."""
import json, os, re, sys, urllib.request
RUNS=(
 (47279904893,"f4195615c38cb3f09e7b512b84a7b6d4dd773720","wellbeing-approved-preview.yml",False),
 (47281713288,"cc1b62181e9e9d418334e4860d2b6937f8aafb23","wellbeing-recover-approved-preview.yml",True),
 (47290205275,"f985f3804608366148bea2c1adf3b4a06742c790","wellbeing-installed-pwa.yml",True),
)
def require(ok,msg):
    if not ok: raise ValueError(msg)
def verify(fetch):
    for run,sha,file,success in RUNS:
        r=fetch("/actions/runs/"+str(run))
        require(r.get("id")==run and r.get("head_branch")=="main" and r.get("head_sha")==sha and r.get("path","").split("@")[0]==".github/workflows/"+file and r.get("status")=="completed","Pinned staging run identity or completion not verified")
        if success: require(r.get("conclusion")=="success","Pinned staging acceptance did not succeed")
        jobs=fetch("/actions/runs/"+str(run)+"/jobs?per_page=100")
        require(jobs.get("total_count")==1 and len(jobs.get("jobs",[]))==1,"Unexpected staging jobs")
        steps={s["name"]:s.get("conclusion") for s in jobs["jobs"][0].get("steps",[])}
        needed={
          47279904893:("Recover exact six private masters","Build and verify accepted package","Transfer to Preview only"),
          47281713288:("Verify private approved package and retire exact test snapshot",),
          47290205275:("Prove genuine PWA installation on disabled Preview before any cloud writes","Verify genuine installed standalone desktop app with approved Preview content","Remove isolated QA Chrome policy if interrupted","Remove transient local private files"),
        }[run]
        require(all(steps.get(n)=="success" for n in needed),"Required staging steps not successful")
    print("PASS: pinned approved transfer, recovery and installed App staging acceptance verified")
def main():
    require(os.environ.get("GITHUB_REPOSITORY")=="shaunoppel-byte/Kindelora-Platform" and os.environ.get("GITHUB_REF")=="refs/heads/main","Unexpected release repository or branch")
    token=os.environ.get("GH_TOKEN","");require(token,"GitHub read token missing")
    def fetch(path):
        req=urllib.request.Request("https://api.github.com/repos/shaunoppel-byte/Kindelora-Platform"+path,headers={"Authorization":"Bearer "+token,"Accept":"application/vnd.github+json","User-Agent":"KINDELORA-QA/1.0"})
        with urllib.request.urlopen(req,timeout=20) as r: return json.load(r)
    verify(fetch)
if __name__=="__main__":
    try: main()
    except ValueError as e: sys.exit("BLOCKED: "+str(e))
    except Exception: sys.exit("BLOCKED: staging evidence read failed")
