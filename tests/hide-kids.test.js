import test from 'node:test';
import assert from 'node:assert/strict';
import {isKidsTitle,filterKidsTitles,emptyLibrary} from '../core.js';
import {normalizePreferences,readGuestPreferences,writeGuestPreferences} from '../preference-sync.js';
import {loadDashboardSection} from '../home-dashboard.js';

test('Hide kids uses Kids and Family genres but retains animation without those genres',()=>{
 const items=[{id:1,type:'tv',genre_ids:[10762]},{id:2,type:'movie',genre_ids:[16,10751]},{id:3,type:'tv',genre_ids:[16,35]},{id:4,type:'movie',genre_ids:[18],genres:[{id:10751}]},{id:5,type:'movie',genre_ids:[]},{id:6,type:'movie',genre_ids:[16,27]}];
 assert.deepEqual(items.map(isKidsTitle),[true,true,false,true,false,false]);
 assert.deepEqual(filterKidsTitles(items,true).map(x=>x.id),[3,5,6]);
 assert.deepEqual(filterKidsTitles(items,false),items);
 assert.equal(isKidsTitle(null),false);
});
test('Hide kids is opt-in and survives guest and account preference normalization',()=>{
 assert.equal(normalizePreferences().browse.hideKids,false);
 assert.equal(normalizePreferences({browse:{hideKids:'true'}}).browse.hideKids,false);
 const storage={data:new Map(),getItem(k){return this.data.get(k)||null;},setItem(k,v){this.data.set(k,v);}};
 writeGuestPreferences(storage,{browse:{hideKids:true,hideWatched:false}});
 assert.equal(readGuestPreferences(storage).browse.hideKids,true);
 assert.equal(readGuestPreferences(storage).browse.hideWatched,false);
 assert.equal(normalizePreferences({browse:{hideKids:true}}).browse.hideKids,true);
});
test('personalized trending respects Hide kids without hiding adult animation',async()=>{
 const base={name:'Test',original_language:'en',first_air_date:'2026-01-01'};
 const kids={...base,id:1,genre_ids:[10762]},adult={...base,id:2,genre_ids:[16,35]};
 const api=async path=>path.startsWith('/trending/tv')?{results:[kids,adult]}:path.startsWith('/trending/movie')?{results:[]}:{results:{US:{flatrate:[{provider_name:'Netflix',provider_id:8}]}}};
 const args={section:'trending',prefs:{services:['netflix'],favorites:[]},library:emptyLibrary(),date:'2026-12-10',api};
 assert.deepEqual((await loadDashboardSection({...args,hideKids:true})).rows.map(x=>x.item.id),[2]);
 assert.deepEqual((await loadDashboardSection({...args,hideKids:false})).rows.map(x=>x.item.id),[1,2]);
});
