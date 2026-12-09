import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizePersonal,savePersonal,readPersonal,teamChoices,favoriteGame,groupFavoriteGames,personalEntries} from '../personalization.js';
import {catalogQuery,providerIds} from '../core.js';
const prefs=normalizePersonal({services:['prime','paramount','prime','bad'],favorites:['NHL:Dallas Stars','NHL:Dallas Stars','MLB:Chicago White Sox','bad'],only:true});
test('preferences validate and persist; empty selection disables personal default',()=>{
 assert.deepEqual(prefs.services,['prime','paramount']);assert.equal(prefs.favorites.length,2);assert.equal(prefs.only,true);assert.equal(teamChoices.length,124);
 const store=new Map(),storage={setItem:(k,v)=>store.set(k,v),getItem:k=>store.get(k)};
 savePersonal(prefs,storage);assert.deepEqual(readPersonal(storage),prefs);assert.equal(normalizePersonal({only:true,services:[]}).only,false);
});
test('favorites are league-specific and distinguish Red Sox and White Sox',()=>{
 assert(favoriteGame({league:'NHL',title:'Dallas Stars vs Toronto Maple Leafs'},prefs));assert(!favoriteGame({league:'NBA',title:'Dallas Stars vs Toronto Maple Leafs'},prefs));
 assert(!favoriteGame({league:'MLB',title:'Boston Red Sox vs Texas Rangers'},prefs));assert(favoriteGame({league:'MLB',title:'Chicago White Sox vs Texas Rangers'},prefs));
});
test('favorite calendar groups broadcasts and excludes past games',()=>{
 const row={id:'nhl-1',league:'NHL',title:'Dallas Stars vs Toronto Maple Leafs',start:'2030-01-02T12:00:00Z',network:'Prime Video',provider:'prime'};
 const games=groupFavoriteGames([row,row,{...row,network:'KDFI'},{...row,id:'old',start:'2029-12-31'}],prefs,Date.parse('2030-01-01'));
 assert.equal(games.length,1);assert.deepEqual(games[0].services,['Prime Video','KDFI']);
});
test('weekly calendar includes saved titles regardless of subscriptions and exactly seven dates',()=>{
 const dates=[{date:'2030-01-01',item:{type:'movie',id:1},service:'netflix'},{date:'2030-01-07',item:{type:'tv',id:2},service:'prime'},{date:'2030-01-08',item:{type:'tv',id:3},service:'prime'},{date:'2030-01-02',item:{type:'movie',id:4},service:'netflix'}];
 assert.deepEqual(personalEntries(dates,new Set(['movie:1']),prefs,'week','2030-01-01','2030-01-07'),dates.slice(0,2));
});
test('personal provider queries combine selected providers and restrict original networks',()=>{
 assert.deepEqual(providerIds([{provider_id:8,provider_name:'Netflix'},{provider_id:9,provider_name:'Amazon Prime Video'},{provider_id:2616,provider_name:'Paramount Plus Essential'}],prefs.services),[9,2616]);
 const q=catalogQuery({type:'tv',service:'mine',personalServices:prefs.services,ids:[9,2616]});
 assert.equal(q.get('with_watch_providers'),'9|2616');assert(q.get('with_networks').split('|').includes('1024'));assert(!q.get('with_networks').split('|').includes('213'));
});
