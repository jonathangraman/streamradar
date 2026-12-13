import test from 'node:test';
import assert from 'node:assert/strict';
import {reconcileNbaRows,nbaTeamId,normalizeNbaSchedule,NBA_SCHEDULE_DAYS} from '../api/sports.js';
const base={league:'NBA',title:'Dallas Mavericks vs Portland Trail Blazers',start:'2026-12-13T01:00:00Z',homeTeamId:nbaTeamId('Mavericks'),awayTeamId:nbaTeamId('Trail Blazers')};
const official={...base,id:'nba-official-1',provider:'regional',network:'KFAA',teamId:base.homeTeamId,broadcastSource:'NBA'};
const espn={...base,id:'nba-2',provider:'regional',network:'KUNP',broadcastTeam:'Portland Trail Blazers',broadcastSource:'ESPN'};
test('reconcile both local sides under a single official game ID',()=>{const r=reconcileNbaRows([official],[espn]);assert.equal(r.length,2);assert(r.every(x=>x.id===official.id));assert.equal(r[1].broadcastSource,'ESPN');});
test('deduplicate same network and local team, preserve distinct national network',()=>{const r=reconcileNbaRows([official],[{...espn,network:'KFAA',broadcastTeam:'Dallas Mavericks'},{...espn,provider:'espn',network:'ESPN',national:true}]);assert.equal(r.length,2);});
test('do not promote unknown or unscoped local broadcast or infer league pass during exclusive game',()=>{const r=reconcileNbaRows([{...official,provider:'prime',network:'Prime Video',national:true}],[{...espn,broadcastTeam:''},{...espn,provider:'leaguepass',expected:true},{...espn,provider:'unknown'}]);assert.equal(r.length,1);assert.equal(r[0].provider,'prime');});
test('preserve games at different times and unknown source fallback',()=>{const r=reconcileNbaRows([{...official,provider:'unknown'}],[{...espn,start:'2026-12-15T01:00:00Z'}]);assert.equal(r.length,2);assert.equal(r[0].provider,'unknown');});

test('official NBA schedule retains second-week games even without broadcast assignments',()=>{
 const now=Date.parse('2026-12-13T00:00:00Z');
 const game={gameId:'0022600999',gameDateTimeUTC:'2026-12-23T01:00:00Z',gameStatus:1,postponedStatus:'N',homeTeam:{teamId:1610612742,teamName:'Dallas Mavericks'},awayTeam:{teamId:1610612749,teamName:'Milwaukee Bucks'}};
 const rows=normalizeNbaSchedule({leagueSchedule:{gameDates:[{games:[game]}]}},now);
 assert.equal(NBA_SCHEDULE_DAYS,14);assert.equal(rows.length,1);assert.equal(rows[0].provider,'unknown');assert.equal(rows[0].homeTeamId,1610612742);
});
