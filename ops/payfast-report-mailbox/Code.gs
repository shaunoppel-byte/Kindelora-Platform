// Standalone Google Apps Script, not a Cloudflare route. Read-only discovery.
// Sender/header matches are hints, never authenticated provider evidence.
function scanPayFastReports(inspect=false){
 const result={ok:false,reason:'unavailable',messages:0,csvCandidates:0,shapeValid:0,shapeRejected:0,oversized:0,truncated:false,providerAuthenticated:false,coverageVerified:false,verified:false,grantEntitlement:false};
 try{
  const owner=Gmail.Users.getProfile('me').emailAddress;
  if(typeof owner!=='string'||owner.toLowerCase()!=='oppelenterprises@gmail.com'){result.reason='wrong_mailbox';return result;}
  const q='newer_than:14d {from:payfast.co.za from:payfast.io from:payfast.help from:payfast.com} filename:csv';
  const page=Gmail.Users.Messages.list('me',{q:q,maxResults:25,includeSpamTrash:false});
  if(page.nextPageToken){result.truncated=true;result.reason='message_limit';return result;}
  const messages=page.messages||[];
  if(!Array.isArray(messages)||messages.length>25){result.reason='message_limit';return result;}
  let total=0;
  for(const item of messages){
   if(typeof item.id!=='string'||!item.id){result.reason='invalid_message';return result;}
   const m=Gmail.Users.Messages.get('me',item.id,{format:'full'});
   result.messages++;
   const pending=[m.payload];let visited=0;
   while(pending.length){
    const p=pending.pop();if(!p||++visited>100){result.reason='mime_limit';return result;}
    if(Array.isArray(p.parts)){if(p.parts.length+pending.length>100){result.reason='mime_limit';return result;}pending.push(...p.parts);}
    if(typeof p.filename!=='string'||!/\.csv$/i.test(p.filename))continue;
    const size=p.body&&p.body.size;
    if(!Number.isSafeInteger(size)||size<=0||size>1048576){result.oversized++;continue;}
    if(!p.body.attachmentId&&typeof p.body.data!=='string')continue;
    total+=size;
    if(total>4194304){result.reason='attachment_limit';return result;}
    result.csvCandidates++;
    if(inspect===true){if(inspectPayFastCsvPart(item.id,p))result.shapeValid++;else result.shapeRejected++;}
   }
  }
  result.ok=true;result.reason=inspect===true?'structural_inspection_only':'discovery_only';return result;
 }catch{return result;}
}
// Only aggregate counts in execution log. Never log message body, headers,
// attachment contents, names, account IDs, payment data or OAuth tokens.
function runPayFastReportDiscovery(){console.log(JSON.stringify(scanPayFastReports()));}

// Local-only structural validation; never authenticates the sender or report.
function inspectPayFastCsvPart(messageId,part){
 try{
  const body=part.body, size=body.size;
  if(!Number.isSafeInteger(size)||size<=0||size>1048576)return false;
  const payload=body.attachmentId?Gmail.Users.Messages.Attachments.get('me',messageId,body.attachmentId):body;
  if(!payload||payload.size!==size||typeof payload.data!=='string'||payload.data.length>Math.ceil(size/3)*4||!/^[A-Za-z0-9_-]+={0,2}$/.test(payload.data))return false;
  const raw=Utilities.base64DecodeWebSafe(payload.data);
  if(raw.length!==size)return false;
  let csv=Utilities.newBlob(raw).getDataAsString('UTF-8');
  const roundtrip=Utilities.newBlob(csv).getBytes();
  if(roundtrip.length!==raw.length||roundtrip.some((v,i)=>(v&255)!==(raw[i]&255)))return false;
  if(csv.charCodeAt(0)===65279)csv=csv.slice(1);
  if(csv.includes('\u0000'))return false;
  const rows=parsePayfastHistory(csv);
  if(!rows||rows.length>=1000)return false;
  // Validate calendar/clock shape only; the report timezone remains unknown.
  return rows.every(r=>{const s=r.Date;if(!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(s))return false;const n=Date.parse(s.replace(' ','T')+'Z');return Number.isFinite(n)&&new Date(n).toISOString().slice(0,19)===s.replace(' ','T');});
 }catch{return false;}
}
// Kept identical to the existing strict CSV parser by regression test.
function parsePayfastHistory(csv){
 if(typeof csv!=='string'||csv.length>1024*1024)return null;
 const rows=[];let row=[],cell='',quoted=false,closed=false;
 for(let i=0;i<csv.length;i++){
  const c=csv[i];
  if(quoted){if(c==='"'){if(csv[i+1]==='"'){cell+='"';i++;}else{quoted=false;closed=true;}}else cell+=c;continue;}
  if(c==='"'){if(cell||closed)return null;quoted=true;continue;}
  if(c===','||c==='\n'||c==='\r'){
   row.push(cell);cell='';closed=false;
   if(c!==','){if(c==='\r'&&csv[i+1]==='\n')i++;rows.push(row);row=[];if(rows.length>1001)return null;}
   continue;
  }
  if(closed)return null;cell+=c;
 }
 if(quoted)return null;
 if(cell||row.length||closed){row.push(cell);rows.push(row);}
 if(!rows.length||rows.length>1001)return null;
 const header=rows.shift();if(new Set(header).size!==header.length)return null;
 const keys=['Date','Type','Sign','Currency','Gross','M Payment ID','PF Payment ID'];
 if(keys.some(k=>!header.includes(k)))return null;
 const cols=keys.map(k=>header.indexOf(k)),out=[];
 for(const r of rows){if(r.length!==header.length)return null;out.push(Object.fromEntries(keys.map((k,i)=>[k,r[cols[i]]])));}
 return out;
}

function runPayFastReportInspection(){console.log(JSON.stringify(scanPayFastReports(true)));}
