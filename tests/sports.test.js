import test from 'node:test';
import assert from 'node:assert/strict';
import {selectSports} from '../sports.js';
import {isNflScheduleVisible,nflViewingWeek} from '../core.js';
import {collectSportsSchedule} from '../api/sports.js';

const event={title:'Example',league:'NFL',provider:'prime',region:'US',source:'https://example.com/schedule',start:'2026-12-18T01:15:00Z'};
const monday={...event,id:'week-14-monday',start:'2026-12-15T01:15:00Z',nflGameState:'post'};
const sunday={...event,id:'week-14-sunday',start:'2026-12-13T18:00:00Z',nflGameState:'post'};
const thursday={...event,id:'week-14-thursday',start:'2026-12-11T01:15:00Z',nflGameState:'post'};
const upcoming={...event,id:'week-15-thursday',nflGameState:'pre'};
const future={...event,id:'week-16-thursday',start:'2026-12-25T01:15:00Z',nflGameState:'pre'};
const tuesday=Date.parse('2026-12-15T14:00:00Z');

test('sports filter US verified-source entries by provider and remove completed previous NFL weeks',()=>{
 const result=selectSports([event,{...event,region:'GB'},{...event,source:'javascript:alert(1)'},{...event,start:'2020-01-01'}],{now:tuesday});
 assert.equal(result.length,1);assert.equal(selectSports([event],{now:tuesday,provider:'netflix'}).length,0);
});
test('Week 14 remains through Monday Night Football and rolls to Week 15 on Tuesday',()=>{
 const rows=[thursday,sunday,monday,upcoming,future];
 assert.equal(nflViewingWeek(Date.parse('2026-12-15T10:59:59Z')),'2026-12-08');
 assert.deepEqual(selectSports(rows,{now:Date.parse('2026-12-15T10:59:59Z')}).map(e=>e.id),rows.map(e=>e.id));
 assert.equal(nflViewingWeek(Date.parse('2026-12-15T11:00:00Z')),'2026-12-15');
 assert.deepEqual(selectSports(rows,{now:tuesday}).map(e=>e.id),[upcoming.id,future.id]);
});
test('rollover uses Eastern daylight time, keeps live late games and excludes stale live flags',()=>{
 assert.equal(nflViewingWeek(Date.parse('2026-09-15T09:59:59Z')),'2026-09-08');
 assert.equal(nflViewingWeek(Date.parse('2026-09-15T10:00:00Z')),'2026-09-15');
 assert.equal(nflViewingWeek(Date.parse('2027-01-01T14:00:00Z')),'2026-12-29');
 assert.equal(isNflScheduleVisible({...monday,nflGameState:'in'},tuesday),true);
 assert.equal(isNflScheduleVisible({...sunday,nflGameState:'in'},tuesday),false);
 assert.equal(isNflScheduleVisible({...event,start:'bad date'},tuesday),false);
 assert.deepEqual(selectSports([{...monday,league:'NBA'}],{now:tuesday}),[]);
});
test('server filters previous NFL week even when ESPN current scoreboard includes finished games',async t=>{
 t.mock.method(Date,'now',()=>tuesday);
 const espn=(id,game,state=game.nflGameState)=>({id,date:game.start,competitions:[{date:game.start,status:{type:{state,completed:state==='post'}},competitors:[{homeAway:'home',team:{displayName:'Home'}},{homeAway:'away',team:{displayName:'Away'}}],broadcasts:[{names:['CBS']}]}]});
 const fixtures=[espn('11',thursday),espn('12',sunday),espn('13',monday),espn('14',upcoming),espn('15',future),espn('16',monday,'in')];
 t.mock.method(globalThis,'fetch',async input=>{
  const url=new URL(input);
  if(url.pathname.includes('/football/nfl/'))return Response.json({events:fixtures,week:{number:15},season:{year:2026,type:2}});
  if(url.hostname==='api-web.nhle.com')return Response.json({gameWeek:[]});
  if(url.hostname==='statsapi.mlb.com')return Response.json({dates:[]});
  if(url.hostname==='cdn.nba.com')return Response.json({leagueSchedule:{gameDates:[]}});
  return Response.json({events:[]});
 });
 const {payload}=await collectSportsSchedule();
 assert.deepEqual(payload.events.filter(e=>e.league==='NFL').map(e=>e.espnEventId),['16','14','15']);
 assert.equal(payload.leagueStatus.NFL.games,3);
 assert.equal(payload.events.find(e=>e.espnEventId==='16').nflGameState,'in');
});
