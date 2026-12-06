"""Read-only immediate checkout audit, separate from trial release. No charges or writes."""
import hashlib
import json
import os
import pathlib
import sys
import time
from plus_trial_release_preflight import api, state, LIVE_FLAGS, PROJECT, require, Blocked
from plus_trial_sandbox_configure import public_json, deployment_ok

BASELINE={
    "functions/api/plus/checkout.js":"6668aad088c9cdb87b39a1f1fcc0107c798809ff",
    "plus-checkout.js":"c986da9baf9e8675fe5d74c8fb71f7ac1ad34a89",
    "functions/_lib/payfast-live-redirect.js":"e25e53306de49ab83dca7ce6c3f8b7bc4e5cfe8e",
    "functions/_lib/plus-live-checkout-orchestration-staged.js":"2ce722b8325ed81349e0dd771ef6bc73ecc237f2",
    "functions/_lib/payfast-live-order-persistence.js":"447917edd0918d2d922313befaa65fc0f27b21a7",
    "functions/_lib/payfast-live-order-preflight.js":"1190fa4c2b9bea9e27a980c5a7698af4ab961f3e",
    "functions/api/plus/payfast-live-itn.js":"4e10a3a55865932207e20ac043f38a2f40db862b",
}
ROOT=pathlib.Path(__file__).resolve().parents[1]
def blob_hash(data):
    return hashlib.sha1(b"blob "+str(len(data)).encode()+b"\x00"+data).hexdigest()
def fingerprints(root=ROOT):
    return {path:blob_hash((root/path).read_bytes())==expected for path,expected in BASELINE.items()}
def report(project, status, registration, login):
    env=project["deployment_configs"]["production"].get("env_vars") or {}
    flags={key:state(env,key) for key in LIVE_FLAGS}
    merchant={key:key in env for key in ("PAYFAST_LIVE_MERCHANT_ID","PAYFAST_LIVE_MERCHANT_KEY","PAYFAST_LIVE_PASSPHRASE","PAYFAST_LIVE_ALLOWED_CIDRS")}
    configured=all(value=="enabled" for value in flags.values())
    require(type(status.get("checkoutAvailable")) is bool,"invalid public readiness response")
    return {"immediate_release_flags":flags,"merchant_configuration_present":merchant,
            "public_checkout_available":status["checkoutAvailable"],
            "public_configuration_agrees":status["checkoutAvailable"]==configured,
            "registration_available":registration.get("available") is True,
            "login_available":login.get("available") is True}
def main():
    checks=fingerprints()
    print(json.dumps({"approved_2026_11_29_baseline":checks},indent=2))
    require(all(checks.values()),"protected payment code differs from approved baseline")
    if len(sys.argv)==2 and sys.argv[1]=="static":return
    require(os.environ.get("GITHUB_REPOSITORY")=="shaunoppel-byte/Kindelora-Platform" and os.environ.get("GITHUB_REF")=="refs/heads/main","protected main only")
    for _ in range(36):
        p=api(os.environ.get("CF_ACCOUNT"),os.environ.get("CF_TOKEN"),"/pages/projects/"+PROJECT)
        if deployment_ok(p.get("canonical_deployment") or {},os.environ.get("GITHUB_SHA")):break
        time.sleep(5)
    else:raise Blocked("exact canonical production deployment not verified")
    result=report(p,public_json("/api/plus/status",200),public_json("/api/member/registration-config",200),public_json("/api/member/login-readiness",200))
    print(json.dumps(result,indent=2))
    require(result["public_configuration_agrees"] and result["public_checkout_available"] and all(result["merchant_configuration_present"].values()) and result["registration_available"] and result["login_available"],"immediate commercial readiness regression")
    print("PASS immediate configuration and protected source integrity; no authenticated handover, live settlement or trial access claimed")
if __name__=="__main__":
    try:main()
    except Blocked as exc:sys.exit("BLOCKED: "+str(exc))
    except Exception:sys.exit("BLOCKED: audit unavailable; details suppressed")
