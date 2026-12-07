"""Read-only production configuration audit, no content, credentials or account IDs in logs."""
import json, os, sys, time
from plus_trial_release_preflight import api, state, require, Blocked, PROJECT

def report(project, sha):
    configs = project.get("deployment_configs") or {}
    prod = configs.get("production") or {}
    preview = configs.get("preview") or {}
    pb = (prod.get("r2_buckets") or {}).get("PRIVATE_MONDAY_MEDIA")
    vb = (preview.get("r2_buckets") or {}).get("PRIVATE_MONDAY_MEDIA")
    def bucket(value):
        return value.get("name") if isinstance(value, dict) else value if isinstance(value, str) else None
    deployed = project.get("canonical_deployment") or {}
    meta = (deployed.get("deployment_trigger") or {}).get("metadata") or {}
    return {
        "canonical_deployment_success": (deployed.get("latest_stage") or {}).get("status") == "success",
        "canonical_matches_workflow_commit": meta.get("commit_hash") == sha,
        "member_auth": state(prod.get("env_vars") or {}, "MEMBER_AUTH_ENABLED"),
        "production_D1_binding_present": bool((prod.get("d1_databases") or {}).get("DB")),
        "production_monday_binding_present": bool(bucket(pb)),
        "preview_monday_binding_present": bool(bucket(vb)),
        "monday_storage_shared_with_preview": bool(bucket(pb) and bucket(pb) == bucket(vb)),
    }
def main():
    require(os.environ.get("GITHUB_REF") == "refs/heads/main" and os.environ.get("GITHUB_REPOSITORY") == "shaunoppel-byte/Kindelora-Platform", "protected main only")
    for _ in range(36):
        p = api(os.environ.get("CF_ACCOUNT"), os.environ.get("CF_TOKEN"), "/pages/projects/" + PROJECT)
        result = report(p, os.environ.get("GITHUB_SHA"))
        if result["canonical_deployment_success"] and result["canonical_matches_workflow_commit"]:
            break
        time.sleep(5)
    print(json.dumps(result, indent=2))
    require(result["canonical_deployment_success"] and result["canonical_matches_workflow_commit"], "exact production deployment not yet verified")
    require(result["member_auth"] == "enabled" and result["production_D1_binding_present"], "member runtime configuration incomplete")
    require(result["production_monday_binding_present"], "PRIVATE_MONDAY_MEDIA missing from production")
    print("PASS configuration audit only; object presence, privacy, editorial approval and actual subscriber access still unverified")
if __name__ == "__main__":
    try: main()
    except Blocked as e: sys.exit("BLOCKED: " + str(e))
    except Exception: sys.exit("BLOCKED: audit unavailable; details suppressed")
