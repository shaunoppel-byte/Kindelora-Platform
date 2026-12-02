export function trafficWindow(period,now=new Date()) {
 const day=now.toISOString().slice(0,10),start=new Date(day+'T00:00:00Z');
 if(period==='rolling7')start.setTime(now.getTime()-7*86400000);
 else if(period==='week')start.setUTCDate(start.getUTCDate()-6);
 else if(period==='month')start.setUTCDate(1);
 else if(period==='launch')start.setTime(Date.parse('2026-11-27T00:00:00Z'));
 else if(period!=='today')return {error:'invalid_period'};
 if(now-start>90*86400000||start>now)return {error:'period_unavailable'};
 return {day,start};
}
