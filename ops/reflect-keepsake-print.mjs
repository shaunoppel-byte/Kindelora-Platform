// Internal synthetic approved-payload renderers. No download, printing, network or sharing side effect.
export function renderApprovedKeepsake(payload,{fictionalSample=false}={}){
 const fail=()=>{throw Error("print preparation rejected")};
 const safe=(s,max)=>{if(typeof s!=="string"||s.length>max)fail();return s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")};
 if(typeof fictionalSample!=="boolean"||!payload||payload.purpose!=="local-print"||payload.document?.phase!=="approved")fail();
 const d=payload.document;if(!Array.isArray(d.chapters)||d.chapters.length<1||d.chapters.length>20)fail();
 let count=0,size=0;
 const chapters=d.chapters.map((c,i)=>{
  if(!Array.isArray(c.entries)||!c.entries.length)fail();
  const entries=c.entries.map(e=>{
   count++;size+=typeof e.text==="string"?e.text.length:0;if(count>100||size>200000)fail();
   if(typeof e.localDate!=="string"||!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(e.localDate))fail();
   return `<article><p class="date">${safe(e.localDate,10)}</p><p class="words">${safe(e.text,20000)}</p></article>`;
  }).join("");
  return `<section class="chapter"><p class="eyebrow">CHAPTER ${i+1}</p><h2>${safe(c.title,120)}</h2>${entries}</section>`;
 }).join("");
 const subtitle=d.mode==="year-in-reflection"?"MY YEAR IN REFLECTION · "+safe(String(d.year),4):d.mode==="life-story"?"MY LIFE STORY":fail();
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'"><meta name="referrer" content="no-referrer"><meta name="robots" content="noindex,nofollow"><title>REFLECT keepsake</title><style>@page{size:A4;margin:20mm}*{box-sizing:border-box}body{max-width:780px;margin:0 auto;padding:24px;color:#18392e;background:#fffdf7;font:16px/1.65 Georgia,serif;overflow-wrap:anywhere}h1{font-size:clamp(2rem,6vw,4rem);line-height:1.15;font-weight:400}h2{font-size:2rem;font-weight:400;border-bottom:1px solid #aa8744;padding-bottom:12px}.eyebrow,.date{font:700 .8rem/1.5 system-ui,sans-serif;letter-spacing:.13em;color:#745a26}.cover{border:2px solid #aa8744;padding:36px;min-height:320px;text-align:center;background:#fffdf7}.cover .eyebrow:first-child{letter-spacing:.2em}.cover h1{margin:38px 0 24px}.cover .cover-rule{width:64px;border:0;border-top:2px solid #aa8744;margin:28px auto}.cover .tagline{font-style:italic;color:#46584c}.export-warning{font:12px/1.5 system-ui,sans-serif;color:#46584c;margin:24px 0 0}.note,.words{white-space:pre-wrap;orphans:3;widows:3}.chapter{margin-top:42px}article{padding:10px 0;border-bottom:1px solid #e6deca}.notice{font:14px/1.5 system-ui,sans-serif;color:#46584c}footer{margin-top:36px;font-size:.8rem;color:#745a26}@media print{body{padding:0;background:#fff}.cover{min-height:210mm;break-after:page;padding-top:34mm}.chapter{break-before:page}h2,.date{break-after:avoid}.notice{display:none}}</style></head><body><main><header class="cover"><p class="eyebrow">KINDELORA · REFLECT</p><p class="eyebrow">${subtitle}</p><h1>${safe(d.title,120)}</h1><hr class="cover-rule"><p class="note">${safe(d.note,10000)}</p><p class="tagline">More than a journal. A lifetime of you.</p>${fictionalSample?'<p class="eyebrow">FICTIONAL ENGINEERING SAMPLE · NOT A MEMBER RECORD</p>':""}<p class="export-warning">Private copy · Printed or saved copies are outside the journal vault.</p></header><p class="notice">Private export. Use your browser print command to save as PDF, if supported. Printed or downloaded copies are not protected by the journal vault.</p>${chapters}</main><footer>REFLECT · Personal keepsake · Selected reflections</footer></body></html>`;
}
export function serializeApprovedKeepsake(payload){
 if(!payload||payload.purpose!=="portable-json"||payload.document?.phase!=="approved")throw Error("export preparation rejected");
 const d=payload.document;
 return JSON.stringify({format:"kindelora-reflect-keepsake",version:1,mode:d.mode,year:d.year,title:d.title,note:d.note,chapters:d.chapters.map(c=>({title:c.title,entries:c.entries.map(e=>({localDate:e.localDate,text:e.text}))}))},null,2);
}
