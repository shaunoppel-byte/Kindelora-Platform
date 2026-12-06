"""Account-wide R2 usage evidence. Analytics estimates only; never authorize uploads or alter billing."""
import datetime as dt
import json
import math
import os
import re
import sys
import urllib.request
import urllib.error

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
def summarize_rest_storage(payload):
    require(payload.get("success") is True and not payload.get("errors"),"R2 storage API failed")
    metrics=payload.get("result")
    require(isinstance(metrics,dict),"Storage metrics unavailable")
    standard=metrics.get("standard")
    require(isinstance(standard,dict),"Standard storage metrics unavailable")
    def bytes_in(metric):
        require(isinstance(metric,dict),"Storage state unavailable")
        return number(metric["payloadSize"])+number(metric["metadataSize"])
    published=bytes_in(standard.get("published"))
    uploaded=bytes_in(standard.get("uploaded"))
    return {"standardPublishedBytes":published,"standardUploadedBytes":uploaded,
            "currentStoragePlusReserveBytes":published+uploaded+PREVIEW_RESERVE+PRODUCTION_RESERVE,
            "indicativeCurrentStandardStorageWithinAllowance":published+uploaded+PREVIEW_RESERVE+PRODUCTION_RESERVE<=STORAGE_ALLOWANCE,
            "storageSnapshotOnly":True}
def summarize_operations(payload):
    require(not payload.get("errors"),"Operations analytics returned errors")
    accounts=payload.get("data",{}).get("viewer",{}).get("accounts",[])
    require(len(accounts)==1,"Account operations unavailable")
    ops=accounts[0].get("r2OperationsAdaptiveGroups")
    require(isinstance(ops,list) and 0<len(ops)<10000,"Missing or truncated operation metrics")
    count=sum(number(row["sum"]["requests"]) for row in ops)
    return {"observedTotalRequests":count,"indicativeAllOperationsWithinClassAAllowance":count+OP_RESERVE<=A_ALLOWANCE,
            "indicativeAllOperationsWithinClassBAllowance":count+OP_RESERVE<=B_ALLOWANCE}
OPERATIONS_QUERY=QUERY[:QUERY.index("   r2StorageAdaptiveGroups")]+"  }\n }\n}\n"
def main():
    account=os.environ.get("CF_ACCOUNT","")
    require(re.fullmatch(r"[a-fA-F0-9]{32}",account),"Account identifier unavailable")
    now=dt.datetime.now(dt.timezone.utc)
    start=now.replace(day=1,hour=0,minute=0,second=0,microsecond=0)
    stamp=lambda x:x.strftime("%Y-%m-%dT%H:%M:%SZ")
    variables={"accountTag":account,"startDate":stamp(start),"endDate":stamp(now)}
    opener=urllib.request.build_opener(NoRedirect())
    def attempt(label,url,parse,query=None):
        data=None if query is None else json.dumps({"query":query,"variables":variables}).encode()
        for name in ("ANALYTICS_TOKEN","RESOURCE_TOKEN"):
            token=os.environ.get(name,"")
            if not token: continue
            try:
                request=urllib.request.Request(url,data=data,headers={"Authorization":"Bearer "+token,"Content-Type":"application/json","User-Agent":"KINDELORA-QA/1.0"})
                with opener.open(request,timeout=12) as response:
                    raw=response.read(4_000_001)
                require(len(raw)<=4_000_000,"Response too large")
                return parse(json.loads(raw))
            except urllib.error.HTTPError as error:
                print(label+": "+name+" HTTP "+str(error.code))
            except (ValueError,KeyError,TypeError):
                print(label+": "+name+" response rejected (schema, missing metrics or API error)")
            except Exception:
                print(label+": "+name+" request unavailable")
        return None
    graphql="https://api.cloudflare.com/client/v4/graphql"
    full=attempt("Combined analytics",graphql,summarize,QUERY)
    if full is not None:
        full.update({"periodStartUTC":stamp(start),"observedThroughUTC":stamp(now)})
        print(json.dumps(full,indent=2))
        return
    storage=attempt("Account storage snapshot","https://api.cloudflare.com/client/v4/accounts/"+account+"/r2/metrics",summarize_rest_storage)
    operations=attempt("Operations analytics",graphql,summarize_operations,OPERATIONS_QUERY)
    report={"periodStartUTC":stamp(start),"observedThroughUTC":stamp(now),
            "storageSnapshotAvailable":storage is not None,"operationsAnalyticsAvailable":operations is not None,
            "storageSnapshot":storage,"operationsAnalytics":operations,
            "reservedAdditionalBytes":PREVIEW_RESERVE+PRODUCTION_RESERVE,"reservedAdditionalRequests":OP_RESERVE,
            "billingHeadroomCertified":False,"automaticTransferAuthorized":False,
            "notes":"REST storage is a potentially delayed snapshot, not GB-month usage. Operations analytics may be sampled. No transfer or billing change. Confirm remaining account allowance in billing dashboard."}
    print(json.dumps(report,indent=2))
    if storage is None or operations is None:
        sys.exit("BLOCKED: incomplete account capacity evidence; no writes or automatic authorization")
if __name__=="__main__":
    try: main()
    except ValueError as exc: sys.exit("BLOCKED: "+str(exc))
