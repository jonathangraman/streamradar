import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyTheatricalRelease,matchesTheaterFilter,theaterBrowseCompare} from '../core.js';
const now='2026-12-10';
const film=(id,title,popularity,vote_count=0)=>({id,type:'movie',title,popularity,vote_count});
const dates=(type,date=now)=>({results:[{iso_3166_1:'US',release_dates:[{type,release_date:date+'T00:00:00Z'}]}]});
test('popular theater filter hides obscure type-3 and limited releases, preserving opt-in access',()=>{
 const popcorn=classifyTheatricalRelease(film(1,'POPCORN!',1.43),dates(2),'now',now);
 const thebes=classifyTheatricalRelease(film(2,'Thebes: The Musical',.0388),dates(3),'now',now);
 const major=classifyTheatricalRelease(film(3,'Popular movie',48),dates(3),'now',now);
 assert.equal(matchesTheaterFilter(popcorn,'popular'),false);assert.equal(matchesTheaterFilter(thebes,'popular'),false);assert.equal(matchesTheaterFilter(major,'popular'),true);
 assert.equal(matchesTheaterFilter(popcorn,'limited'),true);assert.equal(matchesTheaterFilter(thebes,'theatrical'),true);
 assert([popcorn,thebes,major].every(x=>matchesTheaterFilter(x,'all')));
 assert.deepEqual([popcorn,thebes,major].sort(theaterBrowseCompare).map(x=>x.id),[3,2,1]);
});
test('unverified, foreign, streaming-only, and out-of-window dates are excluded',()=>{
 const item=film(1,'Movie',100);
 for(const data of [{results:[]},{results:[{iso_3166_1:'GB',release_dates:[{type:3,release_date:now}]}]},dates(4),dates(3,'2026-10-01')])assert.equal(classifyTheatricalRelease(item,data,'now',now),null);
 assert.equal(matchesTheaterFilter(null,'all'),false);
});
test('theatrical sorting supports newest releases without putting limited entries first',()=>{
 const older=classifyTheatricalRelease(film(1,'Older',80),dates(3,'2026-12-01'),'now',now);
 const newer=classifyTheatricalRelease(film(2,'Newer',10),dates(3),'now',now);
 const limited=classifyTheatricalRelease(film(3,'Limited',90),dates(2),'now',now);
 assert.deepEqual([limited,newer,older].sort(theaterBrowseCompare).map(x=>x.id),[1,2,3]);
 assert.deepEqual([limited,newer,older].sort((a,b)=>theaterBrowseCompare(a,b,'newest')).map(x=>x.id),[2,1,3]);
});
