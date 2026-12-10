import test from 'node:test';
import assert from 'node:assert/strict';
import {displayOfferGroups,featuredSeason,seasonalQueries,parseRoute,pickSubscriptionOffers} from '../core.js';
test('Tulsa King six upstream listings become one Paramount+ tile, not free access',()=>{
 const plans=[{provider_id:2303,provider_name:'Paramount Plus Premium'},{provider_id:2616,provider_name:'Paramount Plus Essential'},{provider_id:1853,provider_name:'Paramount Plus Apple TV channel'},{provider_id:582,provider_name:'Paramount+ Amazon Channel'},{provider_id:633,provider_name:'Paramount+ Roku Premium Channel'}];
 const offers={flatrate:plans,free:[plans[1]]};
 const groups=displayOfferGroups(offers);assert.equal(groups.length,1);assert.equal(groups[0].services.length,1);
 assert.equal(groups[0].services[0].name,'Paramount+');
 assert.equal(groups[0].services[0].detail,'Premium / Essential · Add-ons: Apple TV, Prime Video, Roku');
 assert.equal(pickSubscriptionOffers(offers,['prime']).length,0);
 assert.equal(pickSubscriptionOffers(offers,['paramount']).length,2);
});
test('different streaming services and rental categories remain distinct',()=>{
 const p={provider_id:350,provider_name:'Apple TV'},r={provider_id:2,provider_name:'Apple TV Store'};
 const result=displayOfferGroups({flatrate:[p,{provider_id:8,provider_name:'Netflix'}],rent:[r]});
 assert.equal(result[0].services.length,2);assert.equal(result[1].services[0].name,'Apple TV Store');
});
test('seasonal collections promote in relevant months and use US subscription filters',()=>{
 assert.equal(featuredSeason('2026-09-01'),'season-halloween');assert.equal(featuredSeason('2026-10-31'),'season-halloween');
 assert.equal(featuredSeason('2026-11-01'),'season-christmas');assert.equal(featuredSeason('2026-12-31'),'season-christmas');
 assert.equal(featuredSeason('2027-02-14'),'season-romance');assert.equal(featuredSeason('2027-03-01'),null);
 const christmas=seasonalQueries('season-christmas',[8,2616],2,'2026-12-10')[0];
 assert.equal(christmas.get('with_keywords'),'207317');assert.equal(christmas.get('sort_by'),'primary_release_date.desc');assert.equal(christmas.get('with_watch_providers'),'8|2616');assert.equal(christmas.get('page'),'2');
 assert.equal(christmas.get('with_watch_monetization_types'),'flatrate');assert.equal(christmas.get('primary_release_date.lte'),'2026-12-10');
 assert.equal(seasonalQueries('season-halloween',[8]).length,2);assert.deepEqual(seasonalQueries('season-christmas',[]),[]);
 assert.deepEqual(parseRoute('#browse'),{view:'browse'});assert.deepEqual(parseRoute('#home'),{view:'home'});
});
