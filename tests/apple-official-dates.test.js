import test from 'node:test';
import assert from 'node:assert/strict';
import {correctAppleEpisodes,correctUSSeriesRelease} from '../core.js';
const show={id:292741,name:'Nocturne',networks:[{id:2552}],seasons:[{season_number:1,air_date:'2026-10-29'}],last_episode_to_air:{season_number:1,episode_number:8,air_date:'2026-12-10'},next_episode_to_air:{season_number:1,episode_number:9,air_date:'2026-12-17'}};
test('Nocturne remains upcoming on Thursday and airs on official Friday',()=>{
 const th=correctUSSeriesRelease(show,'/tv/292741','2026-12-10');
 assert.equal(th.last_episode_to_air.episode_number,7);assert.equal(th.next_episode_to_air.episode_number,8);assert.equal(th.next_episode_to_air.air_date,'2026-12-11');
 const fr=correctUSSeriesRelease(show,'/tv/292741','2026-12-11');assert.equal(fr.last_episode_to_air.air_date,'2026-12-11');assert.equal(fr.next_episode_to_air.air_date,'2026-12-18');
});
test('12 12 12 uses verified premiere and Christmas finale',()=>{
 const data={name:'12 12 12',networks:[{id:2552}],seasons:[]};
 const th=correctAppleEpisodes(data,'/tv/123','2026-12-10');assert.equal(th.next_episode_to_air.episode_number,6);assert.equal(th.next_episode_to_air.air_date,'2026-12-11');
 assert.equal(correctAppleEpisodes(data,'/tv/123','2026-12-24').next_episode_to_air.air_date,'2026-12-25');
 const finale=correctAppleEpisodes(data,'/tv/123','2026-12-25');assert.equal(finale.last_episode_to_air.episode_number,8);assert.equal(finale.next_episode_to_air,null);
});
test('season payload dates use verified parent and do not alter unrelated titles',()=>{
 const season={name:'Season 1',episodes:[{episode_number:6,air_date:'2026-12-10'}]};
 const corrected=correctAppleEpisodes(season,'/tv/123/season/1','2026-12-10',{name:'12 12 12',networks:[{id:2552}]});assert.equal(corrected.episodes[0].air_date,'2026-12-11');
 assert.equal(correctAppleEpisodes(season,'/tv/123/season/1','2026-12-10'),season);
 assert.equal(correctAppleEpisodes({name:'12 12 12',networks:[]},'/tv/123','2026-12-10').officialEpisodeSchedule,undefined);
});
