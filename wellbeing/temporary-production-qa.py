"""Founder-approved, non-billable QA fixtures. No payment or real-member writes."""
import datetime as dt
import hashlib,json,os,re,secrets,sys,time,urllib.request,urllib.error
from importlib import import_module

guard=import_module("upload-approved-six")
PREFIX="wellbeing-prod-qa-"
ORIGIN="https://kindelora.pages.dev"
ID=re.compile(r"wellbeing-prod-qa-([0-9]{1,20})-([0-9]{1,6})-([0-9]{13})-([a-f0-9]{24})-(free|plus)")
UUID=re.compile(r"[a-fA-F0-9]{8}(?:-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}")
LIVE_FLAGS=("KINDELORA_PLUS_CHECKOUT_RELEASE_APPROVED","PAYFAST_LIVE_CHECKOUT_ENABLED","PAYFAST_LIVE_ITN_ENABLED","PAYFAST_LIVE_RECURRING_VERIFIED","PAYFAST_LIVE_RENEWAL_ITN_ENABLED","PAYFAST_LIVE_INITIAL_RECURRING_LINK_ENABLED")

def require(ok,msg):
    if not ok: raise ValueError(msg)
def now_iso(ms=None):
    value=dt.datetime.now(dt.timezone.utc) if ms is None else dt.datetime.fromtimestamp(ms/1000,dt.timezone.utc)
    return value.isoformat(timespec="milliseconds").replace("+00:00","Z")
def run_prefix(env):
    run=env.get("GITHUB_RUN_ID",""); attempt=env.get("GITHUB_RUN_ATTEMPT","")
    require(re.fullmatch(r"[0-9]{1,20}",run) and re.fullmatch(r"[0-9]{1,6}",attempt),"Invalid QA workflow identity")
    return PREFIX+run+"-"+attempt+"-"
def valid_row(row,prefix=PREFIX):
    member=row.get("id","")
    return bool(ID.fullmatch(member) and member.startswith(prefix) and row.get("email_normalized")==member+"@example.invalid" and (row.get("password_salt")=="qa-once-v1" or re.fullmatch(r"qa-consumed:[a-f0-9]{64}",row.get("password_salt",""))))
def credential_digest(member,credential):
    return hashlib.sha256(("kin-wellbeing-qa-v1:"+member+":"+credential).encode()).hexdigest()
def commercial_status(config):
    flags=config["production"].get("env_vars") or {}
    for key in LIVE_FLAGS:
        value=flags.get(key)
        require(value is None or value in ({"type":"plain_text","value":"false"},{"type":"plain_text","value":"true"}),"Unrecognized payment flag configuration: "+key)
    return all(flags.get(key)=={"type":"plain_text","value":"true"} for key in LIVE_FLAGS)
def bound_db(config):
    pd=(config["production"].get("d1_databases") or {}).get("DB",{}).get("id","")
    sd=(config["preview"].get("d1_databases") or {}).get("DB",{}).get("id","")
    require(UUID.fullmatch(pd) and UUID.fullmatch(sd) and pd!=sd,"Production/Preview D1 isolation not verified")
    return pd

class TemporaryQA:
    def __init__(self,account,resources,config,env=os.environ):
        require(env.get("GITHUB_REPOSITORY")=="shaunoppel-byte/Kindelora-Platform" and env.get("GITHUB_REF")=="refs/heads/main","Unexpected QA branch")
        require(re.fullmatch(r"[a-fA-F0-9]{32}",account) and resources,"Scoped D1 credential missing")
        self.target=bound_db(config)
        self.prefix=run_prefix(env)
        print("PASS: exact distinct production/Preview D1 binding and workflow identity",flush=True)
        self.base="https://api.cloudflare.com/client/v4/accounts/"+account+"/d1/database/"+self.target+"/query"
        self.token=resources
        self.opener=urllib.request.build_opener(guard.NoRedirect())
        self.issued={}
    def query(self,sql,params=()):
        request=urllib.request.Request(self.base,data=json.dumps({"sql":sql,"params":list(params)}).encode(),method="POST",headers={"Authorization":"Bearer "+self.token,"Content-Type":"application/json","User-Agent":"KINDELORA-QA/1.0"})
        with self.opener.open(request,timeout=25) as response: payload=json.load(response)
        result=payload.get("result")
        require(payload.get("success") is True and isinstance(result,list) and len(result)==1 and result[0].get("success") is True,"Scoped D1 operation failed")
        return result[0]
    def rows(self,sql,params=()):
        rows=self.query(sql,params).get("results")
        require(isinstance(rows,list),"D1 readback unavailable")
        return rows
    def count(self,sql,params=()):
        result=self.rows(sql,params)
        require(len(result)==1 and isinstance(result[0].get("n"),int),"D1 count unavailable")
        return result[0]["n"]
    def write(self,sql,params=(),expected=None):
        n=(self.query(sql,params).get("meta") or {}).get("changes")
        require(isinstance(n,int) and (expected is None or n==expected),"Unexpected fixture mutation count")
        return n
    def preflight(self,config):
        require(bound_db(config)==self.target,"Production D1 binding changed")
        flags=config["production"].get("env_vars") or {}
        # Preserve the approved existing commercial state. QA session hashes are
        # disjoint from ordinary sessions and cannot authenticate to checkout.
        commercial_status(config)
        require(flags.get("MEMBER_AUTH_ENABLED")=={"type":"plain_text","value":"true"},"Member auth not active")
        print("PASS: existing member auth and recognized commercial flag configuration (unchanged)",flush=True)
        # No private values or unrelated member rows returned.
        for label,sql in (
          ("members","SELECT id,email_normalized,password_salt,password_hash,email_verified_at,disabled_at FROM members LIMIT 0"),
          ("member_sessions","SELECT token_hash,member_id,expires_at FROM member_sessions LIMIT 0"),
          ("plus_customers","SELECT id,identity_subject FROM plus_customers LIMIT 0"),
          ("plus_subscriptions","SELECT id,customer_id,brand,status,current_period_end FROM plus_subscriptions LIMIT 0"),
          ("plus_orders","SELECT id,customer_id FROM plus_orders LIMIT 0"),
          ("plus_payfast_recurring_links","SELECT customer_id,subscription_id FROM plus_payfast_recurring_links LIMIT 0")):
            try: self.rows(sql)
            except urllib.error.HTTPError as error: raise ValueError("D1 schema probe "+label+" HTTP "+str(error.code)) from None
            except Exception: raise ValueError("D1 schema probe "+label+" failed") from None
            print("PASS: read-only D1 schema "+label,flush=True)
        print("PASS: isolated production fixture schema; existing payment configuration preserved",flush=True)
    def no_billing(self,member):
        customer="qa-customer-"+member
        require(self.count("SELECT COUNT(*) AS n FROM plus_orders WHERE customer_id=?",(customer,))==0,"Unexpected QA order; stop for investigation")
        require(self.count("SELECT COUNT(*) AS n FROM plus_payfast_recurring_links WHERE customer_id=? OR subscription_id=?",(customer,"qa-complimentary-"+member))==0,"Unexpected QA recurring contract; stop for investigation")
        require(self.count("SELECT COUNT(*) AS n FROM plus_customers WHERE identity_subject=? AND id<>?",(member,customer))==0,"Unexpected QA customer linkage")
        require(self.count("SELECT COUNT(*) AS n FROM plus_subscriptions WHERE customer_id=? AND id<>?",(customer,"qa-complimentary-"+member))==0,"Unexpected QA subscription linkage")
    def cleanup_member(self,row):
        require(valid_row(row),"Unexpected QA identity shape; no deletion")
        member=row["id"];email=row["email_normalized"]
        customer="qa-customer-"+member;subscription="qa-complimentary-"+member
        # First revoke this identity, then remove only exact owned test rows.
        self.no_billing(member)
        self.write("UPDATE members SET disabled_at=? WHERE id=? AND email_normalized=? AND password_salt=?",(now_iso(),member,email,row["password_salt"]),1)
        self.write("DELETE FROM member_sessions WHERE member_id=?",(member,))
        self.write("DELETE FROM plus_subscriptions WHERE id=? AND customer_id=? AND brand='KIN'",(subscription,customer))
        self.write("DELETE FROM plus_customers WHERE id=? AND identity_subject=?",(customer,member))
        self.write("DELETE FROM members WHERE id=? AND email_normalized=? AND password_salt=? AND disabled_at IS NOT NULL",(member,email,row["password_salt"]),1)
        for sql,params in (
          ("SELECT COUNT(*) AS n FROM members WHERE id=?",(member,)),
          ("SELECT COUNT(*) AS n FROM member_sessions WHERE member_id=?",(member,)),
          ("SELECT COUNT(*) AS n FROM plus_customers WHERE id=? OR identity_subject=?",(customer,member)),
          ("SELECT COUNT(*) AS n FROM plus_subscriptions WHERE id=? OR customer_id=?",(subscription,customer))):
            require(self.count(sql,params)==0,"Exact QA cleanup readback failed")
    def cleanup(self,expired=False):
        if expired:
            # At a later authorised dispatch, recover only expired reserved fixtures.
            # Refuse ambiguous/large inventories and never delete a live QA identity.
            rows=self.rows("SELECT id,email_normalized,password_salt FROM members WHERE id GLOB ? ORDER BY id LIMIT 21",(PREFIX+"*",))
            require(len(rows)<=20 and all(valid_row(row) for row in rows),"Ambiguous reserved QA inventory")
            cutoff=int(time.time()*1000)
            rows=[row for row in rows if int(ID.fullmatch(row["id"])[3])<=cutoff]
        else:
            rows=self.rows("SELECT id,email_normalized,password_salt FROM members WHERE id GLOB ? ORDER BY id LIMIT 3",(self.prefix+"*",))
            require(len(rows)<=2 and all(valid_row(row,self.prefix) for row in rows),"Ambiguous current QA inventory")
        for row in rows: self.cleanup_member(row)
        if not expired:
            require(self.count("SELECT COUNT(*) AS n FROM members WHERE id GLOB ?",(self.prefix+"*",))==0,"Current QA identities remain")
        print("PASS: scoped temporary QA cleanup; no commercial records created or removed",flush=True)
    def login(self,member,credential,expected_expiry):
        email=member+"@example.invalid"
        request=urllib.request.Request(ORIGIN+"/api/member/login",method="POST",data=json.dumps({"email":email,"password":credential}).encode(),headers={"Origin":ORIGIN,"Content-Type":"application/json","User-Agent":"KINDELORA-QA/1.0 (+https://kindelora.pages.dev)"})
        with self.opener.open(request,timeout=30) as response:
            result=json.load(response);cookie=response.headers.get("Set-Cookie","")
            require(response.status==200 and result.get("authenticated") is True and result.get("member",{}).get("id")==member and "no-store" in response.headers.get("Cache-Control",""),"QA redemption not verified")
        match=re.fullmatch(r"kindelora_session=([a-f0-9]{64}); Path=/api; Secure; HttpOnly; SameSite=Strict; Max-Age=([0-9]+)",cookie)
        require(match and 0<int(match[2])<=1800,"Unexpected QA session cookie")
        sessions=self.rows("SELECT expires_at FROM member_sessions WHERE member_id=?",(member,))
        require(sessions==[{"expires_at":expected_expiry}],"QA session hard expiry not verified")
        # The credential is one-use. No second session may be created.
        try:
            with self.opener.open(request,timeout=20): raise ValueError("QA credential unexpectedly reusable")
        except urllib.error.HTTPError as error:
            require(error.code==401,"QA replay denial not verified")
        require(self.count("SELECT COUNT(*) AS n FROM member_sessions WHERE member_id=?",(member,))==1,"Unexpected extra QA session")
        return match[1]
    def provision(self,config):
        self.preflight(config)
        self.cleanup(expired=True)
        require(self.count("SELECT COUNT(*) AS n FROM members WHERE id GLOB ?",(PREFIX+"*",))==0,"Existing reserved QA identity requires reconciliation")
        expiry_ms=int(time.time()*1000)+29*60*1000
        expires=now_iso(expiry_ms);nonce=secrets.token_hex(12)
        for role in ("free","plus"):
            member=self.prefix+str(expiry_ms)+"-"+nonce+"-"+role
            credential=secrets.token_hex(32)
            require(ID.fullmatch(member),"Invalid generated QA identity")
            self.write("INSERT INTO members(id,email_normalized,password_salt,password_hash,email_verified_at) VALUES(?,?,?,?,?)",(member,member+"@example.invalid","qa-once-v1",credential_digest(member,credential),now_iso()),1)
            if role=="plus":
                customer="qa-customer-"+member
                self.write("INSERT INTO plus_customers(id,identity_subject) VALUES(?,?)",(customer,member),1)
                self.write("INSERT INTO plus_subscriptions(id,customer_id,brand,status,current_period_end) VALUES(?,?,?,?,?)",("qa-complimentary-"+member,customer,"KIN","active",expires),1)
            self.no_billing(member)
            self.issued[role]=self.login(member,credential,expires)
        require(self.issued["free"]!=self.issued["plus"],"Distinct QA sessions required")
        print("PASS: two expiring one-use synthetic QA sessions; complimentary PLUS, no order, receipt or recurring contract",flush=True)
        return {"QA_PROD_FREE_SESSION":self.issued["free"],"QA_PROD_PLUS_SESSION":self.issued["plus"]}
    def verify_revoked(self):
        for token in self.issued.values():
            request=urllib.request.Request(ORIGIN+"/api/member/entitlement",headers={"Cookie":"kindelora_session="+token,"User-Agent":"KINDELORA-QA/1.0 (+https://kindelora.pages.dev)"})
            try:
                with self.opener.open(request,timeout=20): raise ValueError("Revoked QA session still accepted")
            except urllib.error.HTTPError as error:
                require(error.code==401,"Revoked QA session denial not verified")
        print("PASS: both temporary QA sessions revoked at production endpoint",flush=True)

if __name__=="__main__":
    try:
        # Read-only preflight on main; mutations only on explicit dispatched cleanup.
        preflight=sys.argv[1:]==["--preflight"]
        require(preflight or (not sys.argv[1:] and os.environ.get("RELEASE_MODE")=="activate-temporary-qa" and os.environ.get("CONFIRM")=="APPROVED_TEMPORARY_QA_PRODUCTION_FREE_HEADROOM_VERIFIED"),"Explicit QA cleanup authorisation missing")
        account=os.environ["CF_ACCOUNT"];pages=os.environ["PAGES_TOKEN"];resources=os.environ["RESOURCE_TOKEN"]
        if preflight:
            # Reuse the already-proven private storage/configuration reader and UA.
            config=guard.check_config(account,pages,resources)
        else:
            request=urllib.request.Request("https://api.cloudflare.com/client/v4/accounts/"+account+"/pages/projects/kindelora",headers={"Authorization":"Bearer "+pages,"User-Agent":"KINDELORA-QA/1.0"})
            with urllib.request.build_opener(guard.NoRedirect()).open(request,timeout=30) as response: payload=json.load(response)
            require(payload.get("success") is True,"Project configuration unavailable")
            config=payload["result"]["deployment_configs"]
        fixture=TemporaryQA(account,resources,config)
        if preflight: fixture.preflight(config)
        else: fixture.cleanup()
    except ValueError as error:
        raise SystemExit("BLOCKED: "+str(error)) from None
    except urllib.error.HTTPError as error:
        raise SystemExit("BLOCKED: Cloudflare HTTP "+str(error.code)+"; no private data logged") from None
    except Exception as error:
        raise SystemExit("BLOCKED: scoped QA schema or cleanup requires investigation ("+type(error).__name__+"); no private data logged") from None
