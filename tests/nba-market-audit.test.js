import test from 'node:test';
import assert from 'node:assert/strict';
import {applyNbaMarket,filterNationalLocal} from '../sports.js';

const market=[{teamId:1610612742,name:'mavericks',city:'Dallas',abbr:'DAL'}];
const base={id:'nba-1',league:'NBA',title:'Dallas Mavericks vs Portland Trail Blazers',start:'2026-12-10T23:00:00Z',region:'US',source:'https://www.espn.com/nba/game/_/gameId/1'};
test('NBA ESPN regional team names filter opponent networks and League Pass, preserving local service',()=>{
 const rows=[{...base,provider:'regional',network:'KFAA',broadcastTeam:'Dallas Mavericks'},{...base,provider:'regional',network:'KUNP',broadcastTeam:'Portland Trail Blazers'},{...base,provider:'leaguepass',expected:true}];
 const actual=applyNbaMarket(rows,market);
 assert.equal(actual.length,1);assert.equal(actual[0].network,'KFAA');assert.equal(actual[0].nbaLocal,true);
 assert.deepEqual(applyNbaMarket(rows,[]),rows);
});
test('NBA official team IDs filter regional rows; national broadcasts retained',()=>{
 const rows=[{...base,homeTeamId:1610612742,awayTeamId:1610612757,provider:'regional',teamId:1610612757,network:'Opponent TV'},{...base,provider:'espn',network:'ESPN',national:true}];
 const actual=applyNbaMarket(rows,market);assert.equal(actual.length,1);assert.equal(actual[0].provider,'espn');
});
test('NBA local broadcast unknown stays visible and is not represented as confirmed',()=>{
 const rows=[{...base,provider:'leaguepass',expected:true}];
 const [game]=applyNbaMarket(rows,market);assert.equal(game.provider,'unknown');assert.match(game.availability,/not confirmed/);
});
test('NBA out-of-market games are not altered by Dallas ZIP',()=>{
 const rows=[{...base,title:'Denver Nuggets vs Portland Trail Blazers',provider:'leaguepass',expected:true}];
 assert.deepEqual(applyNbaMarket(rows,market),rows);
});

test('NBA market outage preserves regional games without claiming local availability',()=>{
 const rows=[{id:'dal-mil',league:'NBA',title:'Dallas Mavericks vs Milwaukee Bucks',provider:'regional',network:'KFAA'},{id:'other',league:'NBA',title:'Boston Celtics vs Brooklyn Nets',provider:'unknown'}];
 const adjusted=applyNbaMarket(rows,null);
 assert.equal(filterNationalLocal(adjusted,adjusted).length,2);
 assert.ok(adjusted.every(e=>e.nbaMarketUnconfirmed&&!e.nbaLocal));
 assert.equal(filterNationalLocal(rows,rows).length,0);
});
