// Dated official NFL Week 16 flex announcement (Dec 14, 2026).
// Apply only to exact ESPN event IDs, matchup and kickoff; never override a
// confirmed ESPN network or silently carry these records into another week.
const source='https://media.nfl.com/content/dam/communications/documents/2026/Week%2016%20Schedule%20Announcement.pdf';
const corrections={
 '401873145':{title:'Indianapolis Colts vs Cincinnati Bengals',start:'2026-12-26T21:30:00.000Z'},
 '401873147':{title:'Minnesota Vikings vs Washington Commanders',start:'2026-12-27T01:00:00.000Z'}
};
export function applyOfficialNflCorrections(rows,now=Date.now()){
 if(now<Date.parse('2026-12-14T00:00:00Z')||now>=Date.parse('2026-12-28T05:00:00Z'))return rows;
 const confirmed=new Set(rows.filter(r=>r.league==='NFL'&&r.provider!=='unknown'&&r.network).map(r=>r.espnEventId));
 return rows.map(row=>{
  const fix=Object.hasOwn(corrections,row.espnEventId)?corrections[row.espnEventId]:null;
  if(row.league!=='NFL'||row.provider!=='unknown'||confirmed.has(row.espnEventId)||!fix||row.title!==fix.title||Date.parse(row.start)!==Date.parse(fix.start))return row;
  return {...row,provider:'nflplus',network:'NFL Network',national:true,expected:false,availability:'National · check eligible plan and device',broadcastSource:'NFL',networkSources:['nfl'],networkCrossVerified:false,source};
 });
}
