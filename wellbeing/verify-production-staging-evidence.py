"""Verify the exact staging workflow run before any production transfer or activation."""
import json, os, re, sys, urllib.request
PRODUCTION_ONLY={"consolidated-production-release.py","verify-production-staging-evidence.py","test_consolidated_production_release.py","PRODUCTION-RELEASE-RUNBOOK.md","production-release-qa.mjs","temporary-production-qa.py","temporary-production-qa.test.mjs","test_temporary_production_qa.py"}
# Only these exact reviewed QA-specific changes are permitted after installed
# staging evidence. Ordinary authentication, entitlement and Wellbeing code
# otherwise remain pinned. New QA path is tested separately before activation.
QA_MEMBER_DELTA={"_auth.js":"73b991d6d47afc7576ac1d5f94e868414aa2a903","login.js":"0d61203ccd9a05126a26c330b75cafffa54e6ce7","executive-member-count.js":"bd87d36c6083d0f29899aaf2f4925dd6052f0951"}
# Reviewed independent Study Maven traffic reporting change. The owner-only
# authentication gate is unchanged; neither QA identity can use this route.
FINANCE_MEMBER_DELTA={"executive-traffic.js":"8d229af0122481aa96b6589195441a22a65ed8ca"}
QA_HELPER_SHA="cfbfe2cc775de31034bd0e781ebc4413830f8253"
RUNS=(
 (47279904893,"f4195615c38cb3f09e7b512b84a7b6d4dd773720","wellbeing-approved-preview.yml",False),
 (47281713288,"cc1b62181e9e9d418334e4860d2b6937f8aafb23","wellbeing-recover-approved-preview.yml",True),
)
def require(ok,msg):
    if not ok: raise ValueError(msg)
def verify(fetch, installed_run=None, release_sha=None):
    require(isinstance(installed_run,int) and installed_run>47290205275,"Successful replacement installed run required")
    require(isinstance(release_sha,str) and re.fullmatch(r"[a-f0-9]{40}",release_sha),"Release SHA unavailable")
    installed=fetch("/actions/runs/"+str(installed_run))
    staging_sha=installed.get("head_sha","")
    require(re.fullmatch(r"[a-f0-9]{40}",staging_sha),"Invalid installed run commit")
    require(installed.get("event")=="push","Installed acceptance must run on main push")
    comparison=fetch("/compare/"+staging_sha+"..."+release_sha)
    require(comparison.get("status") in ("identical","ahead") and comparison.get("merge_base_commit",{}).get("sha")==staging_sha,"Staging commit is not release ancestor")
    # Match the complete staging workflow and relevant code trees at both commits,
    # including exact content pins, runtime gate, auth and service worker.
    for path in (".github/workflows/wellbeing-installed-pwa.yml","wellbeing","functions/api/wellbeing","functions/api/member","functions/_lib/plus-entitlement.js","sw.js","manifest.webmanifest"):
        def identity(sha):
            result=fetch("/contents/"+path+"?ref="+sha)
            if isinstance(result,list):
                if path=="functions/api/member":
                    if sha==release_sha:
                        require(all(any(entry["name"]==name and entry["type"]=="file" and entry["sha"]==pin for entry in result) for name,pin in {**QA_MEMBER_DELTA,**FINANCE_MEMBER_DELTA}.items()),"Member code differs from reviewed exact QA and finance pins")
                    return sorted((entry["name"],entry["type"],entry["sha"]) for entry in result if not (entry["type"]=="file" and entry["name"] in (QA_MEMBER_DELTA.keys()|FINANCE_MEMBER_DELTA.keys())))
                return sorted((entry["name"],entry["type"],entry["sha"]) for entry in result if not (path=="wellbeing" and entry["type"]=="file" and entry["name"] in PRODUCTION_ONLY))
            require(path!="functions/api/member","Member directory identity unavailable")
            return result["sha"]
        require(identity(staging_sha)==identity(release_sha),"Staging evidence code differs at "+path)
    require(fetch("/contents/functions/_lib/wellbeing-production-qa-session.js?ref="+release_sha).get("sha")==QA_HELPER_SHA,"QA-specific helper differs from reviewed exact pin")
    for run,sha,file,success in (*RUNS,(installed_run,staging_sha,"wellbeing-installed-pwa.yml",True)):
        r=fetch("/actions/runs/"+str(run))
        require(r.get("id")==run and r.get("head_branch")=="main" and r.get("head_sha")==sha and r.get("path","").split("@")[0]==".github/workflows/"+file and r.get("status")=="completed","Pinned staging run identity or completion not verified")
        if success: require(r.get("conclusion")=="success","Pinned staging acceptance did not succeed")
        jobs=fetch("/actions/runs/"+str(run)+"/jobs?per_page=100")
        require(jobs.get("total_count")==1 and len(jobs.get("jobs",[]))==1,"Unexpected staging jobs")
        steps={s["name"]:s.get("conclusion") for s in jobs["jobs"][0].get("steps",[])}
        needed={
          47279904893:("Recover exact six private masters","Build and verify accepted package","Transfer to Preview only"),
          47281713288:("Verify private approved package and retire exact test snapshot",),
          installed_run:("Reconcile prior installed Preview deployment","Prove genuine PWA installation on disabled Preview before any cloud writes","Verify genuine installed standalone desktop app with approved Preview content","Remove isolated QA Chrome policy if interrupted","Remove transient local private files"),
        }[run]
        require(all(steps.get(n)=="success" for n in needed),"Required staging steps not successful")
    print("PASS: pinned approved transfer, recovery and installed App staging acceptance verified")
def main():
    require(os.environ.get("GITHUB_REPOSITORY")=="shaunoppel-byte/Kindelora-Platform" and os.environ.get("GITHUB_REF")=="refs/heads/main","Unexpected release repository or branch")
    token=os.environ.get("GH_TOKEN","");require(token,"GitHub read token missing")
    def fetch(path):
        req=urllib.request.Request("https://api.github.com/repos/shaunoppel-byte/Kindelora-Platform"+path,headers={"Authorization":"Bearer "+token,"Accept":"application/vnd.github+json","User-Agent":"KINDELORA-QA/1.0"})
        with urllib.request.urlopen(req,timeout=20) as r: return json.load(r)
    raw=os.environ.get("INSTALLED_STAGING_RUN_ID") or "47292304696"
    require(re.fullmatch(r"[0-9]{1,20}",raw),"Exact installed staging run ID required")
    verify(fetch,int(raw),os.environ.get("GITHUB_SHA",""))
if __name__=="__main__":
    try: main()
    except ValueError as e: sys.exit("BLOCKED: "+str(e))
    except Exception: sys.exit("BLOCKED: staging evidence read failed")
