// Conservative source triage, never an applicability or release approval. Unsupported syntax stays unresolved; all output requires review.
export function inspectTrigger(source) {
 const unknown=reason=>({kind:"unresolved",reason});
 if(typeof source!=="string"||source.includes("\t")||source.startsWith("\ufeff"))return unknown("unsupported source format");
 const lines=source.replace(/\r\n/g,"\n").split("\n");
 const tops=lines.map((l,i)=>({l,i})).filter(x=>/^(?:on|'on'|"on") *:/.test(x.l));
 if(tops.length!==1)return unknown("missing or duplicate on");
 const {l,i}=tops[0], inline=l.replace(/^(?:on|'on'|"on") *: */,"").trim(), body=[];
 for(let j=i+1;j<lines.length;j++){const v=lines[j];if(v.trim()&&!/^ /.test(v)&&!v.startsWith("#"))break;body.push(v);}
 const trigger=[l,...body].join("\n").trimEnd();
 const clean=body.filter(v=>v.trim()&&!v.trim().startsWith("#"));
 let events, filters=[];
 if(inline){
  if(clean.length)return unknown("unexpected inline body");
  const m=inline.match(/^\[([a-z_, ]+)\]$/);
  events=m?m[1].split(",").map(x=>x.trim()):/^[a-z_]+$/.test(inline)?[inline]:null;
 }else{
  if(!clean.length)return unknown("empty event mapping");
  const depth=Math.min(...clean.map(v=>v.match(/^ */)[0].length));
  const top=clean.filter(v=>v.match(/^ */)[0].length===depth);
  const keys=top.map(v=>v.trim().match(/^([a-z_]+):(?: *\{\})? *$/));
  if(keys.some(x=>!x))return unknown("complex event mapping");
  events=keys.map(x=>x[1]);
  const start=clean.findIndex(v=>v.match(/^ */)[0].length===depth&&/^pull_request:/.test(v.trim()));
  if(start>=0)for(let j=start+1;j<clean.length&&clean[j].match(/^ */)[0].length>depth;j++)filters.push(clean[j]);
 }
 if(!events||events.some(x=>!x||! /^[a-z_]+$/.test(x))||new Set(events).size!==events.length)return unknown("unsupported or duplicate events");
 const kind=events.includes("pull_request_target")?"target-review":events.includes("pull_request")?(filters.length?"pr-filter-review":"pr-unfiltered"):"no-direct-pr-trigger";
 return {kind,events,trigger,filters,reviewRequired:true};
}
