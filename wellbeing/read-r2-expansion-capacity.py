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
# Cloudflare documents v2 usage as including free-tier consumption, but it is
# restricted alpha. Missing data, incomplete intervals or unfamiliar units
# never imply zero usage or authorize a transfer.
SETTINGS_QUERY = """
query R2Availability($accountTag: string!) {
 viewer { accounts(filter: {accountTag: $accountTag}) {
  settings { r2OperationsAdaptiveGroups { enabled maxDuration maxPageSize notOlderThan } }
 } }
}
"""
def summarize_settings(payload):
    require(not payload.get("errors"),"Settings unavailable")
    accounts=payload.get("data",{}).get("viewer",{}).get("accounts",[])
    require(len(accounts)==1,"Settings account unavailable")
    node=accounts[0]["settings"]["r2OperationsAdaptiveGroups"]
    require(type(node.get("enabled")) is bool,"Dataset availability missing")
    return {"enabled":node["enabled"],**{k:number(node[k]) for k in ("maxDuration","maxPageSize","notOlderThan")}}
def summarize_billing_usage(payload):
    require(payload.get("success") is True and not payload.get("errors"),"Billing usage unavailable")
    rows=payload.get("result")
    require(isinstance(rows,list) and 0<len(rows)<10000,"Missing or truncated billing usage")
    metrics={}
    seen=set()
    for row in rows:
        if row.get("x_ProductFamilyName")!="R2": continue
        metric=row.get("x_BillableMetricId")
        unit=row.get("ConsumedUnit")
        start=row.get("ChargePeriodStart")
        end=row.get("ChargePeriodEnd")
        require(isinstance(metric,str) and re.fullmatch(r"[a-zA-Z0-9_-]{1,120}",metric) and isinstance(unit,str) and re.fullmatch(r"[a-zA-Z0-9 /_-]{1,60}",unit),"Unrecognized R2 metric or unit")
        require(isinstance(start,str) and isinstance(end,str),"Missing charge period")
        start_dt=dt.datetime.fromisoformat(start.replace("Z","+00:00"))
        end_dt=dt.datetime.fromisoformat(end.replace("Z","+00:00"))
        require(start_dt.tzinfo is not None and end_dt.tzinfo is not None and start_dt<end_dt,"Invalid charge period")
        ident=(metric,unit,start,end)
        require(ident not in seen and row.get("ChargeClass")!="Correction","Ambiguous or corrected billing row")
        seen.add(ident)
        quantity=row.get("ConsumedQuantity")
        require(type(quantity) in (int,float) and math.isfinite(quantity) and quantity>=0,"Missing metered quantity")
        key=(metric,unit)
        entry=metrics.setdefault(key,{"metric":metric,"unit":unit,"reportedQuantity":0,"reportedDays":0,"firstPeriodStart":start,"lastPeriodEnd":end})
        entry["reportedQuantity"]+=quantity
        entry["reportedDays"]+=1
        entry["firstPeriodStart"]=min(entry["firstPeriodStart"],start)
        entry["lastPeriodEnd"]=max(entry["lastPeriodEnd"],end)
    require(metrics,"No explicit R2 usage rows")
    return {"reportedR2Metrics":list(metrics.values()),"billingHeadroomCertified":False,"automaticTransferAuthorized":False,"notes":"Provider-reported usage rows only. Units, billing interval, lag, and free allowances require reconciliation; absent metrics are unknown, not zero."}

# The provider confirms the dataset is enabled. Use its documented sum field,
# small independent time windows and a single aggregate, not a 10000-row query.
DAILY_OPERATIONS_QUERY = """
query R2DailyOperations($accountTag: string!, $startDate: Time, $endDate: Time) {
 viewer { accounts(filter: {accountTag: $accountTag}) {
  r2OperationsAdaptiveGroups(limit: 1, filter: {datetime_geq: $startDate, datetime_lt: $endDate}) {
   sum { requests }
  }
 } }
}
"""
def daily_total(payload):
    require(not payload.get("errors"),"Daily operations API returned errors")
    accounts=payload.get("data",{}).get("viewer",{}).get("accounts",[])
    require(len(accounts)==1,"Daily account unavailable")
    rows=accounts[0].get("r2OperationsAdaptiveGroups")
    require(isinstance(rows,list) and len(rows)==1,"Daily total unavailable; empty is not zero")
    return number(rows[0]["sum"]["requests"])
def daily_windows(start,end):
    require(start.tzinfo is not None and end.tzinfo is not None and start<end,"Invalid month window")
    while start<end:
        until=min(start+dt.timedelta(days=1),end)
        yield start,until
        start=until
def summarize_daily(windows,counts):
    require(len(windows)==len(counts) and 0<len(counts)<=31 and all(type(n) is int and n>=0 for n in counts),"Incomplete daily operations")
    total=sum(counts)
    return {"observedTotalRequests":total,"completeDailyWindows":len(counts),
            "indicativeAllOperationsWithinClassAAllowance":total+OP_RESERVE<=A_ALLOWANCE,
            "indicativeAllOperationsWithinClassBAllowance":total+OP_RESERVE<=B_ALLOWANCE,
            "billingHeadroomCertified":False,"automaticTransferAuthorized":False,
            "notes":"Daily disjoint analytics aggregates, possibly sampled or delayed; not certified billing usage."}

def main():
    account=os.environ.get("CF_ACCOUNT","")
    require(re.fullmatch(r"[a-fA-F0-9]{32}",account),"Account identifier unavailable")
    now=dt.datetime.now(dt.timezone.utc)
    start=now.replace(day=1,hour=0,minute=0,second=0,microsecond=0)
    stamp=lambda x:x.strftime("%Y-%m-%dT%H:%M:%SZ")
    variables={"accountTag":account,"startDate":stamp(start),"endDate":stamp(now)}
    opener=urllib.request.build_opener(NoRedirect())
    def attempt(label,url,parse,query=None,query_variables=None):
        data=None if query is None else json.dumps({"query":query,"variables":variables if query_variables is None else query_variables}).encode()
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
    settings=attempt("Operations dataset settings",graphql,summarize_settings,SETTINGS_QUERY,{"accountTag":account})
    if operations is None and settings is not None and settings.get("enabled") is True:
        windows=list(daily_windows(start,now))
        counts=[]
        for index,(lo,hi) in enumerate(windows):
            count=attempt("Daily operations window "+str(index+1),graphql,daily_total,DAILY_OPERATIONS_QUERY,
                          {"accountTag":account,"startDate":stamp(lo),"endDate":stamp(hi)})
            if count is None: break
            counts.append(count)
        if len(counts)==len(windows):
            operations=summarize_daily(windows,counts)
        else:
            print("Daily operations fallback incomplete: "+str(len(counts))+"/"+str(len(windows))+" windows")
    billing=attempt("Billing metered usage v2 (restricted alpha)","https://api.cloudflare.com/client/v4/accounts/"+account+"/billable/usage",summarize_billing_usage)
    report={"operationsDatasetSettings":settings,"billingUsageV2Available":billing is not None,"billingUsageV2":billing,"periodStartUTC":stamp(start),"observedThroughUTC":stamp(now),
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
