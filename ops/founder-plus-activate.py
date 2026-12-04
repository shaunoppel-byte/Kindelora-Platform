"""Explicit founder grant; no payment, password or session writes."""
import os,sys,re,hashlib,datetime,urllib.request,json
from importlib import import_module
sys.path.insert(0,"wellbeing")
qa=import_module("temporary-production-qa")
def main():
    e=os.environ
    qa.require(e.get("CONFIRM")=="APPROVED_FOUNDER_PLUS_1178","Explicit confirmation required")
    email=e.get("FOUNDER_EMAIL","").strip().lower()
    qa.require(bool(re.fullmatch(r"[^@\s]+@[^@\s]+",email)),"Protected founder email required")
    account=e["CF_ACCOUNT"]
    req=urllib.request.Request("https://api.cloudflare.com/client/v4/accounts/"+account+"/pages/projects/kindelora",headers={"Authorization":"Bearer "+e["PAGES_TOKEN"]})
    with urllib.request.build_opener(qa.guard.NoRedirect()).open(req,timeout=30) as response: p=json.load(response)
    qa.require(p.get("success") is True,"Project lookup failed")
    config=p["result"]["deployment_configs"]
    db=qa.TemporaryQA(account,e["RESOURCE_TOKEN"],config)
    db.preflight(config)
    rows=db.rows("SELECT id FROM members WHERE email_normalized=? AND email_verified_at IS NOT NULL AND disabled_at IS NULL",(email,))
    qa.require(len(rows)==1 and not rows[0]["id"].startswith("wellbeing-prod-qa-"),"Unique verified real account required")
    member=rows[0]["id"]
    mode=e.get("MODE")
    qa.require(mode in ("inspect","grant"),"Invalid mode")
    if mode=="inspect":
        print("PASS: unique active verified founder identity; no writes")
        return
    db.query(open("ops/founder-plus-schema.sql").read().split("-- Explicit operator-only schema; not an automatic migration.")[1].strip())
    db.write("INSERT INTO plus_complimentary_grants(member_id,brand,granted_at,granted_by) SELECT id,'KIN',?,? FROM members WHERE id=? AND email_normalized=? AND email_verified_at IS NOT NULL AND disabled_at IS NULL ON CONFLICT(member_id,brand) DO NOTHING",(qa.now_iso(),"founder-approved-1178:"+e["GITHUB_RUN_ID"],member,email))
    qa.require(db.count("SELECT COUNT(*) AS n FROM plus_complimentary_grants g JOIN members m ON m.id=g.member_id WHERE g.member_id=? AND g.brand='KIN' AND g.revoked_at IS NULL AND m.disabled_at IS NULL AND m.email_verified_at IS NOT NULL",(member,))==1,"Grant readback failed; revoked grants are not silently restored")
    print("PASS: exact verified founder complimentary grant readback; no commercial writes")
if __name__=="__main__":
    try: main()
    except Exception as exc: raise SystemExit("BLOCKED: founder operation failed ("+type(exc).__name__+"); no private values logged") from None
