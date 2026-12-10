// REFLECT #1409 items 9, 16, 17. Isolated synthetic prototype, not a production security boundary.
export function createReportSession({readSource,buildPreview}={}){
  // Synthetic candidate only. readSource must eventually be a trusted, authenticated,
  // unlocked vault adapter. This does not establish authentication or secure erasure.
  if(typeof readSource!=="function"||typeof buildPreview!=="function")throw Error("report unavailable");
  let current=null,serial=0,closed=false;
  const fail=()=>{throw Error("report unavailable or action not approved")};
  const source=()=>{
    try {
      const s=readSource();
      if(!s||s.unlocked!==true||typeof s.sessionId!=="string"||!s.sessionId||!Array.isArray(s.entries)||!Array.isArray(s.selectedIds))fail();
      const p=buildPreview({weekStart:s.weekStart,entries:s.entries,selectedIds:s.selectedIds});
      const index=new Map(s.entries.map(x=>[x.id,x]));
      const binding=JSON.stringify([s.sessionId,s.weekStart,s.selectedIds.slice().sort().map(id=>[id,index.get(id).revision,index.get(id).localDate])]);
      return {p,binding};
    } catch {current=null;closed=true;fail();}
  };
  const draft=(preview,binding)=>{
    const text=`My Week in Reflection\n${preview.weekStart} to ${preview.weekEnd}\nSelected entries: ${preview.entryCount}\nDays with selected entries: ${preview.activeDays}`;
    return {revision:++serial,phase:"draft",preview,binding,text};
  };
  const view=()=>Object.freeze({revision:current.revision,phase:current.phase,preview:current.preview,text:current.text});
  const begin=()=>{
    if(closed||current)fail();
    const s=source();current=draft(s.p,s.binding);return view();
  };
  const act=(event)=>{
    if(closed||!current||!event)fail();
    if(event.type==="discard"||event.type==="lock"){current=null;closed=true;return Object.freeze({phase:"closed"});}
    const s=source();
    if(s.binding!==current.binding){current=null;closed=true;fail();}
    if(event.revision!==current.revision)fail();
    switch(event.type){
      case "check":return view();
      case "edit":
        if(typeof event.text!=="string"||!event.text.trim()||event.text.length>20000)fail();
        current={...current,text:event.text,revision:++serial,phase:"draft"};return view();
      case "review":
        if(current.phase!=="draft"||event.completed!==true||!["read","listen"].includes(event.method))fail();
        current={...current,phase:"reviewed"};return view();
      case "approve":
        if(current.phase!=="reviewed"||event.confirmed!==true)fail();
        current={...current,phase:"approved"};return view();
      case "prepare":
        if(current.phase!=="approved"||event.confirmed!==true||!["local-playback","local-pdf","encrypted-archive"].includes(event.purpose))fail();
        if(event.purpose==="local-pdf"&&event.privacyAcknowledged!==true)fail();
        if(event.purpose==="local-playback"&&event.localOnly!==true)fail();
        const payload=Object.freeze({purpose:event.purpose,revision:current.revision,text:current.text});
        // Consume this session. No rendering, playback, persistence or delivery occurs here.
        current=null;closed=true;return payload;
      default:fail();
    }
  };
  return Object.freeze({begin,act});
}
