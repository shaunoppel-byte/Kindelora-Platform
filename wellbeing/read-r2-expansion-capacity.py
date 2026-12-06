"""Account-wide R2 usage evidence. Analytics estimates only; never authorize uploads or alter billing."""
import datetime as dt
import json
import math
import os
import re
import sys
import urllib.request

QUERY = """
query R2ExpansionUsage($accountTag: string!, $startDate: Time, $endDate: Time) {
 viewer {
  accounts(filter: { accountTag: $accountTag }) {
   r2OperationsAdaptiveGroups(limit: 10000, filter: {datetime_geq: $startDate, datetime_leq: $endDate}) {
    sum { requests }
    dimensions { actionType }
   }
   r2StorageAdaptiveGroups(limit: 10000, filter: {datetime_geq: $startDate, datetime_leq: $endDate}) {
    max { payloadSize metadataSize objectCount uploadCount }
    dimensions { bucketName }
   }
  }
 }
}
"""
# Deliberately charge every observed operation against both allowances for this
# conservative indicative calculation, avoiding guesses about operation classes.
STORAGE_ALLOWANCE=10_000_000_000
A_ALLOWANCE=1_000_000
B_ALLOWANCE=10_000_000
PREVIEW_RESERVE=75_000_000
PRODUCTION_RESERVE=75_000_000
OP_RESERVE=10_000
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs): return None
def require(ok,msg):
    if not ok: raise ValueError(msg)
def number(v):
    require(type(v) in (float,int) and math.isfinite(v) and v>=0,"Invalid metric")
    return math.ceil(v)
def summarize(payload):
    require(not payload.get("errors"),"Cloudflare analytics returned errors")
    accounts=payload.get("data",{}).get("viewer",{}).get("accounts",[])
    require(len(accounts)==1,"Account metrics unavailable")
    a=accounts[0]
    ops=a.get("r2OperationsAdaptiveGroups")
    storage=a.get("r2StorageAdaptiveGroups")
    require(isinstance(ops,list) and 0<len(ops)<10000 and isinstance(storage,list) and 0<len(storage)<10000,"Missing or truncated metrics")
    buckets=set()
    observed_storage=0
    pending_uploads=0
    for row in storage:
        name=row["dimensions"]["bucketName"]
        require(isinstance(name,str) and name and name not in buckets,"Unexpected bucket dimension")
        buckets.add(name)
        m=row["max"]
        observed_storage+=number(m["payloadSize"])+number(m["metadataSize"])
        pending_uploads+=number(m["uploadCount"])
    require({"kindelora-wellbeing-preview","kindelora-wellbeing-production"}.issubset(buckets),"Expected private buckets missing from analytics")
    observed_requests=sum(number(row["sum"]["requests"]) for row in ops)
    estimated_storage=observed_storage+PREVIEW_RESERVE+PRODUCTION_RESERVE
    estimated_requests=observed_requests+OP_RESERVE
    return {"observedBucketCount":len(buckets),"sumObservedPeakBytesPerBucket":observed_storage,"sumObservedPeakPendingUploads":pending_uploads,"observedTotalRequests":observed_requests,"reservedAdditionalBytes":PREVIEW_RESERVE+PRODUCTION_RESERVE,"reservedAdditionalRequests":OP_RESERVE,"indicativeStorageWithinAllowance":estimated_storage<=STORAGE_ALLOWANCE,"indicativeAllOperationsWithinClassAAllowance":estimated_requests<=A_ALLOWANCE,"indicativeAllOperationsWithinClassBAllowance":estimated_requests<=B_ALLOWANCE,"billingHeadroomCertified":False,"automaticTransferAuthorized":False,"notes":"Analytics are potentially sampled/delayed; calendar-month observation, not an invoice or future usage guarantee. Sum of bucket maxima is an indicative conservative storage proxy, not GB-month billing. Missing buckets, storage class and other account usage must be reconciled in billing dashboard. No writes or automatic authorization."}
def main():
    account=os.environ.get("CF_ACCOUNT","")
    require(re.fullmatch(r"[a-fA-F0-9]{32}",account),"Account identifier unavailable")
    now=dt.datetime.now(dt.timezone.utc)
    start=now.replace(day=1,hour=0,minute=0,second=0,microsecond=0)
    stamp=lambda x:x.strftime("%Y-%m-%dT%H:%M:%SZ")
    body=json.dumps({"query":QUERY,"variables":{"accountTag":account,"startDate":stamp(start),"endDate":stamp(now)}}).encode()
    opener=urllib.request.build_opener(NoRedirect())
    for name in ("ANALYTICS_TOKEN","RESOURCE_TOKEN"):
        token=os.environ.get(name,"")
        if not token: continue
        try:
            request=urllib.request.Request("https://api.cloudflare.com/client/v4/graphql",data=body,headers={"Authorization":"Bearer "+token,"Content-Type":"application/json","User-Agent":"KINDELORA-QA/1.0"})
            with opener.open(request,timeout=35) as response:
                raw=response.read(4_000_001)
            require(len(raw)<=4_000_000,"Analytics response too large")
            report=summarize(json.loads(raw))
        except Exception:
            continue
        report.update({"periodStartUTC":stamp(start),"observedThroughUTC":stamp(now)})
        print(json.dumps(report,indent=2))
        return
    sys.exit("BLOCKED: account R2 analytics unavailable with existing scoped credentials; no writes or automatic authorization")
if __name__=="__main__":
    try: main()
    except ValueError as exc: sys.exit("BLOCKED: "+str(exc))
