// Standalone Google Apps Script, not a Cloudflare route. Read-only discovery.
// Sender/header matches are hints, never authenticated provider evidence.
function scanPayFastReports(){
 const result={ok:false,reason:'unavailable',messages:0,csvCandidates:0,oversized:0,truncated:false,providerAuthenticated:false,coverageVerified:false,verified:false,grantEntitlement:false};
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
   }
  }
  result.ok=true;result.reason='discovery_only';return result;
 }catch{return result;}
}
// Only aggregate counts in execution log. Never log message body, headers,
// attachment contents, names, account IDs, payment data or OAuth tokens.
function runPayFastReportDiscovery(){console.log(JSON.stringify(scanPayFastReports()));}
