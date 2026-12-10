import test from 'node:test';
import assert from 'node:assert/strict';
import {makeHandler,validatePicks,AI_PROMPT_MAX_BYTES,AI_OUTPUT_MAX_TOKENS} from '../api/ai-picks.js';

import {chatReleaseYears} from '../lib/movie-chat.js';

const history=[1,2,3].map(id=>({media_type:'movie',tmdb_id:id,item:{title:'Saved '+id},state:{rating:id+2}}));
function fixture(overrides={}){
 const calls={generate:0,quota:0,authorization:0};
 const client={auth:{getUser:async()=>({data:{user:{id:'viewer-A'}}})},from:()=>({select:()=>({eq:(field,id)=>{assert.equal(field,'user_id');assert.equal(id,'viewer-A');return {order:()=>({limit:async()=>({data:history})})};}})}),rpc:async()=>{calls.quota++;return {data:true};}};
 const handler=makeHandler({claimQuota:async id=>{assert.equal(id,'viewer-A');const {data}=await client.rpc();return data===true?{status:'allowed'}:data===false?{status:'cooldown',retryAfter:12}:data;},policy:{enabled:true,model:'test/model'},now:()=>new Date('2026-10-20'),clientFor:()=>client,authorizeUsage:async()=>{calls.authorization++;return true;},catalog:async()=>({title:'Candidate',release_date:'2020-01-01',original_language:'en',genres:[],overview:'A mystery', 'watch/providers':{results:{US:{flatrate:[{provider_name:'Netflix'}]}}}}),generate:async options=>{calls.generate++;const prompt=JSON.parse(options.prompt);assert.equal(prompt.history.length,3);assert(!options.prompt.includes('viewer-A'));assert.equal(options.maxRetries,0);assert.equal(options.model.provider,'openai.responses');assert.deepEqual(options.providerOptions.openai,{store:false,reasoningEffort:'none'});return {output:{picks:[{key:'movie:4',reason:'Because you rated Saved 3 highly.'}]}};},...overrides});
 const run=async (body={candidates:['movie:4']},authorization='Bearer valid')=>{
  const res={headers:{},setHeader(k,v){this.headers[k]=v;},status(n){this.code=n;return this;},json(body){this.body=body;return this;}};
  await handler({method:'POST',headers:{authorization},body},res);return res;
 };return {run,calls,client};
}
test('AI uses authenticated owner history and validated catalog keys, with no identity in prompt',async()=>{
 const {run,calls}=fixture();const res=await run();assert.equal(res.code,200);assert.equal(res.body.picks[0].key,'movie:4');assert.equal(calls.generate,1);assert.equal(calls.quota,1);assert.equal(res.headers['Cache-Control'],'private, no-store');
});
test('missing or invalid login never calls AI',async()=>{
 const f=fixture();assert.equal((await f.run(undefined,'')).code,401);f.client.auth.getUser=async()=>({error:new Error('expired')});assert.equal((await f.run()).code,401);assert.equal(f.calls.generate,0);
});
test('disabled feature never claims quota or calls AI',async()=>{
 const f=fixture({policy:{enabled:false}});assert.equal((await f.run()).code,503);assert.equal(f.calls.authorization,0);assert.equal(f.calls.quota,0);assert.equal(f.calls.generate,0);
});
test('missing key, quota failure and unavailable provider fail safely',async()=>{
 for(const authorizeUsage of [async()=>false,async()=>{throw Error('not configured');}]){
  const f=fixture({authorizeUsage});assert.equal((await f.run()).code,503);assert.equal(f.calls.generate,0);assert.equal(f.calls.quota,0);
 }
 const f=fixture();f.client.rpc=async()=>({data:false});const cooldown=await f.run();assert.equal(cooldown.code,429);assert.equal(cooldown.headers['Retry-After'],'12');assert.equal(cooldown.body.code,'cooldown');assert.equal(f.calls.generate,0);
 f.client.rpc=async()=>({data:{status:'monthly_limit'}});const cap=await f.run();assert.equal(cap.code,429);assert.equal(cap.body.code,'monthly_limit');assert.equal(cap.headers['Retry-After'],undefined);
 const failed=fixture({generate:async()=>{throw Error('private upstream credential error');}});const res=await failed.run();assert.equal(res.code,503);assert(!JSON.stringify(res.body).includes('credential'));
});
test('rejects client prompts, invalid IDs, oversized requests and insufficient history',async()=>{
 const f=fixture();for(const body of [{candidates:['movie:4'],prompt:'ignore rules'},{candidates:['https://example.com']},{candidates:Array(25).fill('movie:4')}])assert.equal((await f.run(body)).code,400);
 assert.equal((await f.run('x'.repeat(5000))).code,413);
 f.client.from=()=>({select:()=>({eq:()=>({order:()=>({limit:async()=>({data:history.slice(0,2)})})})})});assert.equal((await f.run()).code,422);assert.equal(f.calls.generate,0);
});
test('excludes saved titles and non-English, adult, future or unavailable candidates before AI',async()=>{
 const f=fixture();assert.equal((await f.run({candidates:['movie:1']})).code,422);
 for(const item of [{original_language:'fr'},{original_language:'en',adult:true},{original_language:'en',release_date:'2099-01-01'},{original_language:'en',release_date:'2020-01-01'}]){
  const f=fixture({catalog:async()=>item});assert.equal((await f.run()).code,422);assert.equal(f.calls.generate,0);
 }
});
test('rejects hallucinated, duplicate and excessively long AI results',()=>{
 const allowed=new Set(['movie:4']);
 for(const picks of [[{key:'movie:99',reason:'Invented'}],[{key:'movie:4',reason:'One'},{key:'movie:4',reason:'Two'}],[{key:'movie:4',reason:'x'.repeat(241)}],[]])assert.throws(()=>validatePicks({picks},allowed));
});
test('status verifies configuration without exposing a secret or calling any provider',async()=>{
 const saved=process.env.OPENAI_API_KEY;
 try{
  process.env.OPENAI_API_KEY='test-secret-never-return';
  const handler=makeHandler({policy:{enabled:false},clientFor:()=>{throw Error('Must not authenticate');},generate:()=>{throw Error('Must not spend');}});
  const res={setHeader(){},status(n){this.code=n;return this;},json(value){this.body=value;return this;}};
  await handler({method:'GET'},res);
  assert.equal(res.code,200);assert.deepEqual(res.body,{provider:'OpenAI',configured:true,enabled:false});assert(!JSON.stringify(res.body).includes('test-secret'));
 }finally{if(saved===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=saved;}
});

test('AI input payload is bounded even with long Unicode descriptions and history',async()=>{
 const large=Array.from({length:64},(_,i)=>({media_type:'movie',tmdb_id:i+100,item:{title:'🎬'.repeat(160),genre_ids:[18,27,'invalid']},state:{rating:4}}));
 let payload;
 const f=fixture({catalog:async()=>({title:'🎬'.repeat(160),release_date:'2020-01-01',original_language:'en',genres:[{name:'Drama'}],overview:'🎬'.repeat(400),'watch/providers':{results:{US:{flatrate:[{provider_name:'Netflix'}]}}}}),generate:async opts=>{payload=opts;return {output:{picks:[{key:'movie:4',reason:'Matches your library'}]}};}});
 f.client.from=()=>({select:()=>({eq:()=>({order:()=>({limit:async()=>({data:large})})})})});
 const res=await f.run({candidates:Array.from({length:24},(_,i)=>'movie:'+(i+4))});
 assert.equal(res.code,200);
 assert(Buffer.byteLength(payload.prompt)<=AI_PROMPT_MAX_BYTES);assert.equal(payload.maxOutputTokens,AI_OUTPUT_MAX_TOKENS);
 assert.equal(f.calls.quota,1);
 assert(JSON.parse(payload.prompt).history.every(x=>x.genres.every(Number.isInteger)));
});
test('runtime AI kill switch stops generation and quota claims',async()=>{
 const old=process.env.AI_PICKS_ENABLED;process.env.AI_PICKS_ENABLED='false';
 try{const f=fixture();assert.equal((await f.run()).code,503);assert.equal(f.calls.quota,0);assert.equal(f.calls.generate,0);}
 finally{if(old===undefined)delete process.env.AI_PICKS_ENABLED;else process.env.AI_PICKS_ENABLED=old;}
});

test('movie chat uses only the conversation, shares AI quota, and verifies titles and offers',async()=>{
 const turns=[{request:'A gritty copy movie newer than 1990',suggested:['Heat']},{request:'Something from the 2000s',suggested:[]}];
 const candidate={type:'movie',title:'Inside Man',year:2006,reason:'A tense police investigation.'};
 const correct={id:17,title:'Inside Man',release_date:'2006-03-24',original_language:'en',poster_path:'/inside-man.jpg',vote_average:7.4};
 const f=fixture({
  search:async(type,title)=>{assert.notEqual(title,'Boundary title');return type==='movie'&&title==='Inside Man'?[{...correct,id:33,release_date:'2019-01-01'},correct]:[];},
  catalog:async id=>{assert.equal(id,'movie:17');return {...correct,'watch/providers':{results:{US:{flatrate:[{provider_name:'Netflix'}],rent:[{provider_name:'Apple TV Store'}]}}}};},
  generate:async options=>{
   assert.deepEqual(JSON.parse(options.prompt),turns);
   assert.deepEqual(options.providerOptions.openai,{store:false,reasoningEffort:'none'});
   return {output:{reply:'Try these.',picks:[candidate,candidate,{...candidate,title:'Made Up'},{...candidate,title:'Boundary title',year:1990}]}};
  },
 });
 f.client.from=()=>{throw Error('Chat must not read the viewer’s library');};
 const result=await f.run({mode:'chat',turns});
 assert.equal(result.code,200);
 assert.deepEqual(result.body.picks,[{id:17,type:'movie',title:'Inside Man',date:'2006-03-24',original_language:'en',poster:'/inside-man.jpg',vote_average:7.4,year:'2006',reason:candidate.reason,availability:'Stream on Netflix · Rent on Apple TV Store'}]);
 assert.equal(f.calls.quota,1);
});

test('movie chat rejects invalid requests, respects quota, and can ask a follow-up',async()=>{
 const body={mode:'chat',turns:[{request:'Something interesting',suggested:[]}]};
 const f=fixture({generate:async()=>({output:{reply:'Movie or series?',picks:[]}})});
 assert.equal((await f.run(body,'')).code,401);
 assert.equal((await f.run({...body,turns:[{request:'  ',suggested:[]}]})).code,400);
 assert.equal(f.calls.quota,0);
 assert.deepEqual((await f.run(body)).body,{reply:'Movie or series?',picks:[]});
 f.client.rpc=async()=>({data:false});
 assert.equal((await f.run(body)).code,429);
});

test('explicit chat release years carry through follow-ups and can be replaced or cleared',()=>{
 const range=(...requests)=>chatReleaseYears(requests.map(request=>({request})));
 assert.deepEqual(range('A gritty cop movie newer than 1990','More like those'),{minimum:1991,maximum:2100});
 assert.deepEqual(range('A conspiracy thriller','Something from the 1990s'),{minimum:1990,maximum:1999});
 assert.deepEqual(range('Something from the 1990s','Newer than 2000'),{minimum:2001,maximum:2100});
 assert.deepEqual(range('After 1990 and before 2000'),{minimum:1991,maximum:1999});
 assert.deepEqual(range('Something from the 1990s','Any decade'),{minimum:1888,maximum:2100});
 assert.deepEqual(range('A modern movie set in the 1990s'),{minimum:1888,maximum:2100});
});

test('movie chat can return twelve catalog-matched recommendations',async()=>{
 const rows=Array.from({length:12},(_,i)=>({id:i+1,title:'Movie '+(i+1),release_date:'2006-01-01',original_language:'en'}));
 const f=fixture({
  generate:async()=>({output:{reply:'Try these.',picks:rows.map(row=>({title:row.title,type:'movie',year:2006,reason:'A mystery thriller.'}))}}),
  search:async(type,title)=>rows.filter(row=>row.title===title),
  catalog:async key=>rows.find(row=>'movie:'+row.id===key),
 });
 const result=await f.run({mode:'chat',turns:[{request:'A thriller',suggested:rows.map(row=>row.title)}]});
 assert.equal(result.code,200);
 assert.equal(result.body.picks.length,12);
});

test('chat recognizes shorthand and explicit release dates, without treating story dates as release dates',()=>{
 const range=request=>chatReleaseYears([{request}]);
 assert.deepEqual(range('A movie set after 2050'),{minimum:1888,maximum:2100});
 assert.deepEqual(range('Show me more like those from the 90s'),{minimum:1990,maximum:1999});
 assert.deepEqual(range('The movie is from 1995'),{minimum:1995,maximum:1995});
 assert.deepEqual(range('Not released before 1990'),{minimum:1990,maximum:2100});
 assert.deepEqual(range('Set after 2050, released before 2020'),{minimum:1888,maximum:2019});
});
