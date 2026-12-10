import {NFL_SOURCES} from './nfl-broadcast-reconcile.js';

// Manually verified preview snapshot, 2026 NFL regular season Week 14.
// Sources: https://programminginsider.com/nfl-2026-regular-season-week-14-tv-and-announcer-schedule/
// and https://506sports.com/nfl.php?yr=2026&wk=14
// No automated scraping. Replace with an authorized weekly feed before production.
const crews={
 '401873109':['2026-12-11','Al Michaels','Kirk Herbstreit','Kaylee Hartung'],
 '401873110':['2026-12-13','Andrew Catalon','Logan Ryan','AJ Ross'],
 '401873111':['2026-12-13','Kevin Harlan','Trent Green','Melanie Collins'],
 '401873112':['2026-12-13','Ian Eagle','Ross Tucker','Evan Washburn'],
 '401873113':['2026-12-13','Jim Nantz','J.J. Watt','Tracy Wolfson'],
 '401873114':['2026-12-13','Chris Myers','Mark Schlereth','Jen Hale'],
 '401873115':['2026-12-13','Tom McCarthy','Robert Turbin','Tiffany Blackmon'],
 '401873116':['2026-12-13','Kevin Kugler','Daryl Johnston','Allison Williams'],
 '401873117':['2026-12-13','Kenny Albert','Jonathan Vilma','Megan Olivi'],
 '401873118':['2026-12-13','Spero Dedes','Adam Archuleta','Aditi Kinkhabwala'],
 '401873119':['2026-12-13','Kevin Burkhardt','Tom Brady','Erin Andrews','Tom Rinaldi'],
 '401873120':['2026-12-13','Joe Davis','Greg Olsen','Pam Oliver'],
 '401873121':['2026-12-13','Adam Amin','Drew Brees','Kristina Pink'],
 '401873122':['2026-12-14','Mike Tirico','Cris Collinsworth','Melissa Stark'],
 '401873123':['2026-12-15','Joe Buck','Troy Aikman','Lisa Salters','Laura Rutledge']
};
export function nflBroadcastCrew(event,weekly=null){
 if(event?.league==='NFL'&&weekly&&Object.hasOwn(weekly,String(event.espnEventId))){
  const row=weekly[String(event.espnEventId)];const start=Date.parse(event.start);
  if(row&&Number.isFinite(start)&&new Date(start).toISOString().slice(0,10)===row.date&&typeof row.playByPlay==='string'&&row.playByPlay.trim()&&typeof row.analyst==='string'&&row.analyst.trim())return {playByPlay:row.playByPlay,analyst:row.analyst,reporters:Array.isArray(row.reporters)?row.reporters.filter(x=>typeof x==='string'):[],source:(Array.isArray(row.crewSources)?row.crewSources:[]).map(id=>NFL_SOURCES[id]?.name).filter(Boolean).join(' / ')||'Verified weekly feed',crossVerified:row.crewCrossVerified===true,asOf:row.asOf||''};
 }
 if(event?.league!=='NFL'||!Object.hasOwn(crews,String(event.espnEventId)))return null;
 const [day,playByPlay,analyst,...reporters]=crews[String(event.espnEventId)];
 const start=Date.parse(event.start);
 if(!Number.isFinite(start)||new Date(start).toISOString().slice(0,10)!==day)return null;
 return {playByPlay,analyst,reporters,source:'Programming Insider / 506 Sports',sourceUrl:'https://programminginsider.com/nfl-2026-regular-season-week-14-tv-and-announcer-schedule/',asOf:'2026-12-09'};
}
