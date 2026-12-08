import json
import os
import re
import sys
import urllib.request
import urllib.error

# Read-only diagnostic. No mutations, queries against customer records or secrets in output.
NAME = "kindelora-report-intake"
def main():
    account = os.environ.get("CF_ACCOUNT") or os.environ.get("CF_ACCOUNT_VAR", "")
    token = os.environ.get("CF_TOKEN", "")
    if not re.fullmatch(r"[a-fA-F0-9]{32}", account) or not token:
        sys.exit("BLOCKED: read-only diagnostic credentials unavailable")
    base = "https://api.cloudflare.com/client/v4/accounts/" + account
    def get(path):
        req = urllib.request.Request(base + path, headers={"Authorization": "Bearer " + token, "Accept": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=15) as response:
                payload = json.load(response)
        except urllib.error.HTTPError as error:
            sys.exit("BLOCKED: Cloudflare read-only API HTTP " + str(error.code))
        except Exception:
            sys.exit("BLOCKED: Cloudflare read-only request unavailable")
        if payload.get("success") is not True:
            sys.exit("BLOCKED: Cloudflare read-only response unsuccessful")
        return payload
    page = get("/d1/database?per_page=100&page=1")
    rows = page.get("result")
    info = page.get("result_info") or {}
    if not isinstance(rows, list) or not isinstance(info.get("total_count"), int) or info["total_count"] != len(rows) or info.get("total_pages", 1) > 1:
        sys.exit("BLOCKED: D1 inventory incomplete")
    print("Account D1 database count: " + str(len(rows)))
    matches = [r for r in rows if r.get("name") == NAME]
    if len(matches) > 1:
        sys.exit("BLOCKED: database name ambiguous")
    print("Dedicated intake database present: " + str(bool(matches)))
    project = get("/pages/projects/kindelora").get("result") or {}
    prod = (project.get("deployment_configs") or {}).get("production") or {}
    bindings = prod.get("d1_databases") or {}
    def dbid(name):
        item = bindings.get(name)
        return item.get("id") if isinstance(item, dict) else item
    primary, sandbox, intake = (dbid(n) for n in ("DB","PAYFAST_SANDBOX_DB","REPORT_INTAKE_DB"))
    print("Intake binding configured: " + str(bool(intake)))
    isolated = bool(matches and primary and intake and intake == matches[0].get("uuid") and intake not in (primary,sandbox))
    print("Intake binding matches dedicated database and is isolated: " + str(isolated))
    env = prod.get("env_vars") or {}
    def state(name):
        item = env.get(name)
        if item is None:
            return "missing"
        if item.get("type") != "plain_text":
            return "opaque"
        return "enabled" if item.get("value") == "true" else "not_enabled"
    for name in ("KINDELORA_REPORT_INTAKE_ENABLED","KINDELORA_REPORT_INTAKE_DB_VERIFIED","KINDELORA_LIVE_TRIAL_CHECKOUT_RELEASE_APPROVED","KINDELORA_LIVE_TRIAL_ACCESS_RELEASE_APPROVED"):
        print(name + ": " + state(name))
    print("Dedicated HMAC secret configured: " + str("KINDELORA_REPORT_INTAKE_HMAC_HEX" in env))
    print("Read-only inventory complete; no account plan, database schema, secret value or payment state verified or modified.")
if __name__ == "__main__":
    main()
