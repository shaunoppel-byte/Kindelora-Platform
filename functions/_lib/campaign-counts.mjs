export const channels=['tiktok','facebook','instagram','whatsapp'];
export function campaignCounts(rows){
 if(!Array.isArray(rows)||rows.length>8)throw Error('Invalid source');
 const counts=Object.fromEntries(channels.map(c=>[c,null])),seen=new Set();
 for(const r of rows){const p=r.dimensions?.requestPath,m=/^\/discover-(tiktok|facebook|instagram|whatsapp)(?:\.html)?$/.exec(p||'');
 if(!m||seen.has(p)||!Number.isSafeInteger(r.count)||r.count<0)throw Error('Invalid row');
 seen.add(p);counts[m[1]]=(counts[m[1]]??0)+r.count;if(!Number.isSafeInteger(counts[m[1]]))throw Error('Overflow');}
 return counts;
}
