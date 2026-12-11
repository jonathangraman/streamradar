import test from 'node:test';
import assert from 'node:assert/strict';
import {hasReleaseJourney,upcomingTheaterInRange} from '../release-plan.js';
import {theaterBrowseCompare} from '../core.js';
const now='2026-12-11',item={type:'movie',date:'2026-12-11'},range=d=>d.startsWith('2026-12');
test('direct streaming movies and TV do not get a release journey',()=>{assert.equal(hasReleaseJourney(item,{theaterDate:null,digitalDates:[],streaming:[{date:now}]},now),false);assert.equal(hasReleaseJourney({...item,type:'tv'},{theaterDate:now},now),false);assert.equal(hasReleaseJourney(item,{theaterDate:now},now),true);});
test('theater timelines require a future theatrical date in the selected period',()=>{for(const d of ['2026-10-02','2026-12-04',now,'2027-01-01',null])assert.equal(upcomingTheaterInRange({theaterDate:d,streaming:[{date:'2026-12-22'}]},range,now),false);assert.equal(upcomingTheaterInRange({theaterDate:'2026-12-18'},range,now),true);});
test('coming soon sorts limited and regular releases chronologically',()=>{assert.ok(theaterBrowseCompare({theaterDate:'2026-12-18',theaterRelease:'limited'},{theaterDate:'2026-12-25',theaterRelease:'theatrical'},'popular','soon')<0);});
