import test from 'node:test';
import assert from 'node:assert/strict';
import {setDynamicVerifiedOffers,applyDynamicEpisodeDates,upcomingPremiere,reconcileCalendarPremieres,movieStreamingEvents,calendarSeasonEpisodes,correctAppleEpisodes} from '../core.js';
const base={item:{type:'tv',id:1},date:'2026-12-13',season:1,service:'apple'};
test('prefer concrete episode to broad premiere for same provider and day',()=>{const a={...base,kind:'season',label:'Series premiere'},b={...base,kind:'episode',episode:1};assert.deepEqual(reconcileCalendarPremieres([a,b]),[b]);});
test('preserve confirmed full season drop and different providers',()=>{const a={...base,kind:'season',label:'Season 1 · All 8 episodes'},b={...base,kind:'episode',episode:1},c={...b,service:'netflix'};assert.deepEqual(reconcileCalendarPremieres([a,b,c]),[a,c]);});

test('reviewed official US movie premiere supersedes conflicting same-provider metadata',()=>{
 const item={id:1458300,type:'movie',release_dates:{results:[{iso_3166_1:'US',release_dates:[{type:4,release_date:'2026-11-27T00:00:00Z',note:'Netflix'}]}]}};
 assert.deepEqual(movieStreamingEvents(item,'netflix','2026-11-20').map(e=>e.date),['2026-11-25']);
 assert.deepEqual(movieStreamingEvents(item,'netflix','2026-11-26'),[]);
});

test('verified episode date survives conflicting next-episode metadata',()=>{
 const source='https://www.apple.com/tv-pr/';
 const episodes=[{episode_number:1,air_date:'2026-12-18',releaseSource:source},{episode_number:2,air_date:'2026-12-25'}];
 const rows=calendarSeasonEpisodes(1,2,episodes,{season_number:1,episode_number:1,air_date:'2026-12-17'});
 assert.deepEqual(rows.map(e=>e.date),['2026-12-18','2026-12-25']);assert.equal(rows[0].source,source);
});

test('Apple January premiere dates and two-episode launch are preserved',()=>{
 for(const [id,date,total] of [[290825,'2027-01-06',8],[215528,'2027-01-22',10]]){
 const data=correctAppleEpisodes({seasons:[{season_number:1}]},'/tv/'+id,'2026-12-13');
 assert.equal(data.first_air_date,date);assert.equal(data.next_episode_to_air.air_date,date);
 const season=correctAppleEpisodes({episodes:Array.from({length:total},(_,i)=>({episode_number:i+1}))},'/tv/'+id+'/season/1','2026-12-13');
 assert.equal(season.episodes[0].air_date,date);assert.equal(season.episodes[1].air_date,date);assert.ok(season.episodes[2].air_date>date);
 }
});

test('December HBO Max and Peacock premieres use verified streaming dates',()=>{
 for(const [id,service] of [[1403676,'max'],[1432474,'peacock']]){
 const events=movieStreamingEvents({id,type:'movie',date:'2026-08-20',release_dates:{results:[]}},service,'2026-12-13');
 assert.equal(events[0]?.date,'2026-12-18');assert.equal(events[0]?.service,service);
 }
});

test('dynamic release records preserve movie, season and episode identities',()=>{
 const base={tmdb_id:987654,service:'apple',confidence:'verified',source_url:'https://www.apple.com/tv-pr/',review_until:'2027-02-01'};
 try{setDynamicVerifiedOffers([{...base,media_type:'movie',season:0,episode:0,release_date:'2027-01-06'},{...base,media_type:'tv',season:2,episode:0,release_date:'2027-01-08'},{...base,media_type:'tv',season:2,episode:2,release_date:'2027-01-15'}]);
 assert.equal(movieStreamingEvents({id:987654,type:'movie'},'apple','2026-12-13')[0]?.date,'2027-01-06');
 assert.equal(upcomingPremiere({id:987654,type:'tv'},'2026-12-13')?.date,'2027-01-08');
 assert.equal(applyDynamicEpisodeDates({episodes:[{episode_number:2,air_date:'2027-01-14'}]},'/tv/987654/season/2','2026-12-13').episodes[0].air_date,'2027-01-15');
 }finally{setDynamicVerifiedOffers([]);}
});
