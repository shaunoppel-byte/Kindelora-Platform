// Isolated adapter candidate; subject MUST be established by trusted server authorization per request. No public routes or bindings.
export function createD1Adapter({db,subject,enabled=false,queries}){
 const valid=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
 const revision=x=>Number.isSafeInteger(x)&&x>=0;
 const bytes=(x,min,max)=>Array.isArray(x)&&x.length>=min&&x.length<=max&&Array.from(x).every(b=>Number.isInteger(b)&&b>=0&&b<=255);
 const same=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]);
 if(enabled!==true||!valid(subject)||!db||typeof db.prepare!=='function'||!queries)throw Error('Storage unavailable');
 const stmt=(sql,...args)=>db.prepare(sql).bind(...args);
 const changed=async(sql,...args)=>{const r=await stmt(sql,...args).run();if(r?.success!==true||![0,1].includes(r?.meta?.changes))throw Error('Write acknowledgement unavailable');return r.meta.changes;};
 function envelope(row){if(!row||!revision(row.revision)||row.revision===0||!bytes(row.iv,12,12)||!bytes(row.ciphertext,17,60016))throw Error('Invalid stored envelope');return {version:1,revision:row.revision,iv:[...row.iv],ciphertext:[...row.ciphertext]};}
 async function read(entry){if(!valid(entry))throw Error('Invalid entry');const row=await stmt(queries.read,subject,entry).first();return row===null?null:envelope(row);}
 return Object.freeze({
  read,
  async save(entry,expected,e){
   if(!valid(entry)||!revision(expected)||!e||Object.keys(e).sort().join(',')!=='ciphertext,iv,revision,version'||e.version!==1||!revision(e.revision)||e.revision<=expected||!bytes(e.iv,12,12)||!bytes(e.ciphertext,17,60016))throw Error('Invalid entry');
   const r=e.revision,iv=[...e.iv],ciphertext=[...e.ciphertext],i=Uint8Array.from(iv),c=Uint8Array.from(ciphertext);
   const count=expected===0?await changed(queries.create,subject,entry,r,i,c,0):await changed(queries.update,r,i,c,subject,entry,expected,r);
   if(count===1)return {revision:r,replayed:false};
   const existing=await read(entry);
   if(existing?.revision===r&&same(existing.iv,iv)&&same(existing.ciphertext,ciphertext))return {revision:r,replayed:true};
   throw Error('Revision conflict');
  },
  async remove(entry,expected){if(!valid(entry)||!revision(expected)||expected===0)throw Error('Invalid entry');if(await changed(queries.remove,subject,entry,expected)!==1)throw Error('Delete not confirmed');return {deleted:true};},
  async list(cursor='',limit=20){
   if((cursor!==''&&!valid(cursor))||!Number.isSafeInteger(limit)||limit<1||limit>50)throw Error('Invalid page');
   const result=await stmt(queries.export,subject,cursor,limit).all();
   if(result?.success!==true||!Array.isArray(result.results)||result.results.length>limit)throw Error('Export unavailable');
   let prior=cursor;
   return result.results.map(row=>{if(!valid(row.entry)||row.entry<=prior)throw Error('Invalid export order');prior=row.entry;return {entry:row.entry,envelope:envelope(row)};});
  }
 });
}
