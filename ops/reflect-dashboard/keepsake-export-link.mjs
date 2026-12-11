// Fictional-only, user-clicked local HTML download; no network or automatic download.
export function createSampleExportLink({makeBlob,createURL,revokeURL}={}){
 const fail=()=>{throw Error("fictional export unavailable")};
 if(![makeBlob,createURL,revokeURL].every(f=>typeof f==="function"))fail();
 let url=null,closed=false,source=null;
 function clear(){const old=url;url=null;source=null;if(old)revokeURL(old)}
 function close(){closed=true;clear()}
 function prepare(prepared){
  if(closed||!prepared||prepared.document?.phase!=="approved"||typeof prepared.markup!=="string"||!prepared.markup.startsWith("<!doctype html>")||!prepared.markup.includes("FICTIONAL ENGINEERING SAMPLE")||prepared.markup.length>300000)fail();
  if(source===prepared&&url)return Object.freeze({url,filename:"REFLECT-Fictional-Keepsake.html"});
  clear();
  const next=createURL(makeBlob(prepared.markup));
  if(typeof next!=="string"||!next.startsWith("blob:"))fail();
  url=next;source=prepared;return Object.freeze({url,filename:"REFLECT-Fictional-Keepsake.html"});
 }
 return Object.freeze({prepare,clear,close});
}
