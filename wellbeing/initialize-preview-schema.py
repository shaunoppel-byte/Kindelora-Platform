"""Initialize only a dedicated, empty Wellbeing preview D1 using existing schemas."""
import json
import os
import re
import sqlite3
import sys
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from urllib.error import HTTPError

NAME = "kindelora-wellbeing-preview"
MIGRATIONS = ("0001_member_identity.sql", "0002_member_verified_email.sql", "0001_plus_persistence.sql")
TABLES = {"members", "member_sessions", "member_login_limits", "member_invitations",
          "member_email_verifications", "member_registration_limits", "plus_customers",
          "plus_orders", "plus_payment_events", "plus_subscriptions"}

def statements(root):
    for name in MIGRATIONS:
        pending = ""
        for line in (root / "migrations" / name).read_text().splitlines():
            if line.strip().startswith("--"):
                continue
            pending += line + "\n"
            if not sqlite3.complete_statement(pending):
                continue
            stmt = pending.strip()
            pending = ""
            if re.fullmatch(r"PRAGMA\s+foreign_keys\s*=\s*ON\s*;", stmt, re.I):
                continue
            if not re.match(r"CREATE\s+(?:UNIQUE\s+)?(?:TABLE|INDEX)\s+IF\s+NOT\s+EXISTS\b", stmt, re.I):
                raise ValueError("Unexpected migration statement")
            yield stmt
        if pending.strip():
            raise ValueError("Incomplete migration statement")

def initialize(get_pages, get_resources, query, root):
    configs = get_pages("/pages/projects/kindelora")["deployment_configs"]
    prod, preview = configs["production"], configs["preview"]
    def ids(config, kind, field):
        return {k: v[field] for k,v in (config.get(kind) or {}).items()}
    pd, sd = ids(prod,"d1_databases","id"), ids(preview,"d1_databases","id")
    pr, sr = ids(prod,"r2_buckets","name"), ids(preview,"r2_buckets","name")
    matches = get_resources("/d1/database?" + urlencode({"name":NAME,"per_page":100}))
    if not isinstance(matches,list) or len(matches)>=100:
        raise ValueError("Ambiguous database inventory")
    matches = [d for d in matches if d.get("name")==NAME]
    target = matches[0].get("uuid") if len(matches)==1 else None
    if not isinstance(target,str) or not re.fullmatch(r"[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}",target):
        raise ValueError("Dedicated database not identified")
    if sd.get("DB")!=target or not pd.get("DB") or set(pd.values()) & set(sd.values()):
        raise ValueError("Database isolation check failed")
    if pr.get("WELLBEING_PRIVATE")!="kindelora-wellbeing-production" or sr.get("WELLBEING_PRIVATE")!=NAME or set(pr.values()) & set(sr.values()):
        raise ValueError("R2 isolation check failed")
    env=preview.get("env_vars") or {}
    for key in ("KINDELORA_WELLBEING_RELEASE_APPROVED","MEMBER_AUTH_ENABLED","PAYFAST_LIVE_CHECKOUT_ENABLED","PAYFAST_LIVE_ITN_ENABLED","PAYFAST_LIVE_RENEWAL_ITN_ENABLED","PAYFAST_LIVE_INITIAL_RECURRING_LINK_ENABLED","KINDELORA_PLUS_CHECKOUT_RELEASE_APPROVED","PAYFAST_SANDBOX_CHECKOUT_ENABLED","PAYFAST_SANDBOX_ITN_ENABLED"):
        item=env.get(key)
        if item is not None and (item.get("type")!="plain_text" or item.get("value")!="false"):
            raise ValueError("Preview activation or payment flag not safely disabled")
    def tables():
        return {r["name"] for r in query(target,"SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%'")}
    existing=tables()
    if not existing <= TABLES:
        raise ValueError("Unexpected existing preview tables")
    for name in sorted(existing):
        if query(target,"SELECT COUNT(*) AS count FROM "+name)[0]["count"]!=0:
            raise ValueError("Preview database is not empty")
    for stmt in statements(root):
        query(target,stmt)
    if tables()!=TABLES:
        raise ValueError("Preview schema incomplete")
    print("PASS: exact isolated preview database and ten schema tables verified")
    print("No customer records, synthetic accounts, payment records, or production writes performed.")

def main():
    if os.environ.get("CONFIRM")!="INITIALIZE_EMPTY_PREVIEW_ONLY":
        sys.exit("BLOCKED: confirmation missing")
    account=os.environ.get("CF_ACCOUNT") or os.environ.get("CF_ACCOUNT_VAR","")
    pages=os.environ.get("PAGES_TOKEN","")
    resources=os.environ.get("RESOURCE_TOKEN","")
    if not re.fullmatch(r"[0-9a-fA-F]{32}",account) or not pages or not resources:
        sys.exit("BLOCKED: credentials unavailable")
    base="https://api.cloudflare.com/client/v4/accounts/"+account
    def api(path,token,body=None):
        req=Request(base+path,data=None if body is None else json.dumps(body).encode(),method="GET" if body is None else "POST",headers={"Authorization":"Bearer "+token,"Content-Type":"application/json","Accept":"application/json"})
        with urlopen(req,timeout=20) as resp:
            payload=json.load(resp)
        if not payload.get("success") or payload.get("result") is None:
            raise ValueError("Cloudflare API unsuccessful")
        return payload["result"]
    def query(target,sql):
        rows=api("/d1/database/"+target+"/query",resources,{"sql":sql})
        if not isinstance(rows,list) or len(rows)!=1 or not rows[0].get("success"):
            raise ValueError("D1 query unsuccessful")
        return rows[0].get("results") or []
    try:
        initialize(lambda p:api(p,pages),lambda p:api(p,resources),query,Path(__file__).resolve().parents[1])
    except HTTPError as exc:
        sys.exit("BLOCKED: Cloudflare HTTP "+str(exc.code))
    except ValueError as exc:
        sys.exit("BLOCKED: "+str(exc))
    except Exception:
        sys.exit("BLOCKED: unexpected initialization error; inspect before retry")
if __name__=="__main__":
    main()
