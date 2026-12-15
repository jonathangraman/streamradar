// Regional games are the Sunday afternoon CBS/FOX windows, in Eastern time.
const eastern = new Intl.DateTimeFormat('en-US', {timeZone:'America/New_York', year:'numeric',month:'2-digit',day:'2-digit',hour:'numeric',hourCycle:'h23',weekday:'short'});
const parts = stamp => Object.fromEntries(eastern.formatToParts(new Date(stamp)).map(({type,value})=>[type,value]));
export function regionalSunday(start) {
 const stamp=Date.parse(start);
 if(!Number.isFinite(stamp))return null;
 const p=parts(stamp);
 return p.weekday==='Sun'&&Number(p.hour)>=13&&Number(p.hour)<17?`${p.year}-${p.month}-${p.day}`:null;
}
export function nextCoverageSunday(now=Date.now()) {
 const p=parts(now),day=new Date(`${p.year}-${p.month}-${p.day}T00:00:00Z`);
 const offset=(7-day.getUTCDay())%7;
 day.setUTCDate(day.getUTCDate()+(offset===0&&Number(p.hour)>=17?7:offset));
 return day.toISOString().slice(0,10);
}
export function validCoverageWindow(week,now=Date.now(),leadDays=14){
 const date=week?.date;
 if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date))return false;
 const stamp=Date.parse(date+'T00:00:00Z'),expires=Date.parse(week.expiresAt);
 return Number.isFinite(stamp)&&new Date(stamp).toISOString().slice(0,10)===date&&new Date(stamp).getUTCDay()===0&&
  Number.isFinite(expires)&&expires>now&&expires>stamp&&expires<=stamp+30*3600000&&now>=stamp-leadDays*86400000;
}

// Small, manually reviewed set of factual assignments, not a scraped feed.
// The two listings agreed on the entire DFW Sunday-afternoon slate on Dec 15.
// Never extrapolate these ZIPs, dates or game IDs to any other market/week.
export const reviewedCoverageWeeks=[{
 date:'2026-12-20',expiresAt:'2026-12-21T05:00:00Z',checkedAt:'2026-12-15T14:14:00Z',
 source:'https://nflcoveragemaps.com/week-15/',
 reviewSource:'https://thesportsmaps.com/tv-markets/dallas-fort-worth.html',
 zipToDma:{'75025':'623','75093':'623','75034':'623'},
 markets:{'623':{name:'Dallas–Fort Worth',complete:{cbs:true,fox:true},
  cbs:[['401873130','',''],['401873136','','']],fox:[['401873129','','']]}}
}];
