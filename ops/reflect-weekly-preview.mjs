// REFLECT #1409: isolated candidate, not an integrated vault, report approval, or release.
// This helper does not read the network, storage, journal text, or audio.
export function buildWeeklyPreview({weekStart,entries,selectedIds}={}){
  // Synthetic-only, local calendar dates, explicitly selected approved-entry metadata.
  // Caller must supply authenticated vault metadata in any future integration.
  const fail=()=>{throw new Error("invalid weekly preview input")};
  const day=value=>{
    if(typeof value!=="string"||!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value))fail();
    const ms=Date.parse(value+"T00:00:00Z");
    if(!Number.isFinite(ms)||new Date(ms).toISOString().slice(0,10)!==value)fail();
    return ms/86400000;
  };
  const idValid=id=>typeof id==="string"&&/^[a-zA-Z0-9_-]{1,128}$/.test(id);
  const first=day(weekStart);
  if(!Array.isArray(entries)||!Array.isArray(selectedIds)||entries.length>10000||selectedIds.length>10000)fail();
  const byId=new Map();
  for(const entry of entries){
    if(!entry||!idValid(entry.id)||byId.has(entry.id))fail();
    byId.set(entry.id,entry);
  }
  const picked=new Set(),counts=Array(7).fill(0);
  for(const id of selectedIds){
    if(!idValid(id)||picked.has(id)||!byId.has(id))fail();
    const entry=byId.get(id);
    if(entry.phase!=="approved"||!Number.isSafeInteger(entry.revision)||entry.revision<1||entry.approvedRevision!==entry.revision)fail();
    const offset=day(entry.localDate)-first;
    if(offset<0||offset>6)fail();
    picked.add(id);counts[offset]++;
  }
  const dates=counts.map((count,i)=>Object.freeze({date:new Date((first+i)*86400000).toISOString().slice(0,10),count}));
  if(dates.some(x=>x.date.length!==10))fail();
  return Object.freeze({kind:"weekly-count-preview",weekStart,weekEnd:dates[6].date,entryCount:picked.size,activeDays:counts.filter(n=>n>0).length,days:Object.freeze(dates)});
}
