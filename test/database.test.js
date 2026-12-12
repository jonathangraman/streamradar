import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';

test('real PostgreSQL policies isolate two users and reject anonymous access and ownership changes',async()=>{
 const db=new PGlite();
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema auth,public to anon,authenticated;grant execute on function auth.uid() to anon,authenticated;
    insert into auth.users values ('10000000-0000-4000-8000-0000000000a1'),('10000000-0000-4000-8000-0000000000b2');`);
  // Simulate obsolete deployed tables with historical permissive grants.
  for(const table of ['watchlist','seen_it','ratings','recs'])await db.exec('create table public.'+table+'(id bigint);alter table public.'+table+' enable row level security;grant all on public.'+table+' to anon,authenticated;create policy "allow anon" on public.'+table+' for all using (true) with check (true);');
  for(const file of (await readdir(new URL('../supabase/migrations/',import.meta.url))).sort())await db.exec(await readFile(new URL('../supabase/migrations/'+file,import.meta.url),'utf8'));
  const a='10000000-0000-4000-8000-0000000000a1',b='10000000-0000-4000-8000-0000000000b2';
  const asUser=async id=>{await db.exec('reset role;set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);};
  const patch=[{media_type:'movie',tmdb_id:1,item:{id:1,type:'movie',title:'A private title'},state:{watchlisted:true,rating:5}}];
  for(const role of ['anon','authenticated']){
   await db.exec('reset role;set role '+role);
   for(const table of ['watchlist','seen_it','ratings','recs']){
    await assert.rejects(db.exec('select * from public.'+table),/permission denied/);
    await assert.rejects(db.exec('insert into public.'+table+' values (1)'),/permission denied/);
   }
  }
  await asUser(a);await db.query('select public.sync_library_entries($1::jsonb)',[JSON.stringify(patch.map(x=>({...x,expected_user:a})))]);
  assert.equal((await db.query('select * from public.library_entries')).rows.length,1);
  await asUser(b);assert.equal((await db.query('select * from public.library_entries')).rows.length,0);
  assert.equal((await db.query('update public.library_entries set state=$1::jsonb where user_id=$2 returning *',['{}',a])).rows.length,0);
  await assert.rejects(db.query('insert into public.library_entries(user_id,media_type,tmdb_id) values ($1,$2,$3)',[a,'movie',2]),/row.level security/i);
  await assert.rejects(db.query('select public.sync_library_entries($1::jsonb)',[JSON.stringify(patch.map(x=>({...x,expected_user:a})))]),/Account changed/);
  await db.query('select public.sync_library_entries($1::jsonb)',[JSON.stringify(patch.map(x=>({...x,expected_user:b})))]);
  assert.equal((await db.query('select user_id from public.library_entries')).rows[0].user_id,b);
  await assert.rejects(db.query('update public.library_entries set user_id=$1 where user_id=$2',[a,b]),/row.level security/i);
  await assert.rejects(db.exec('truncate public.library_entries'),/permission denied/);
  await assert.rejects(db.exec('delete from public.library_entries'),/permission denied/);
  await asUser(a);await db.query('select public.sync_library_entries($1::jsonb)',[JSON.stringify([{...patch[0],expected_user:a,state:{watchlisted:false,dismissed:true}}])]);
  assert.deepEqual((await db.query('select state from public.library_entries')).rows[0].state,{watchlisted:false,rating:5,dismissed:true});
  // Real PostgreSQL quota checks: direct table writes are forbidden, cooldown
  // persists without a daily cap, and all users share the monthly safety cap.
  const reserve=async id=>(await db.query('select public.reserve_streamradar_ai($1::uuid) as reservation',[id])).rows[0].reservation;
  await assert.rejects(db.exec('select public.claim_ai_pick()'),/permission denied/);
  await assert.rejects(reserve(a),/permission denied/);
  await assert.rejects(db.exec('select * from streamradar_ai.ai_pick_usage'),/permission denied/);
  const asServer=()=>db.exec('reset role;set role service_role');
  await asServer();assert.deepEqual(await reserve(a),{status:'allowed'});
  const cooldown=await reserve(a);assert.equal(cooldown.status,'cooldown');assert(cooldown.retryAfter>0&&cooldown.retryAfter<=30);
  assert.deepEqual(await reserve(b),{status:'allowed'});
  await db.exec("reset role;update streamradar_ai.ai_pick_usage set calls=5,last_call=now()-interval '1 minute'");
  await asServer();assert.deepEqual(await reserve(a),{status:'allowed'});
  await db.exec("reset role;update streamradar_ai.ai_pick_usage set day=current_date-1,last_call=now()-interval '1 minute'");
  await asServer();assert.deepEqual(await reserve(a),{status:'allowed'});
  await db.exec("reset role;update streamradar_ai.ai_pick_usage set calls=0,last_call=now()-interval '1 minute';update streamradar_ai.ai_pick_month set calls=200");
  await asServer();assert.deepEqual(await reserve(b),{status:'monthly_limit'});
  await asUser(a);
  await assert.rejects(db.query('select public.sync_library_entries($1::jsonb)',[JSON.stringify([{...patch[0],expected_user:a,state:{rating:9}}])]),/valid_state/);
  for(const rating of [0.5,1,1.5,2,2.5,3,3.5,4,4.5,5]){
   await db.query('select public.sync_library_entries($1::jsonb)',[JSON.stringify([{...patch[0],expected_user:a,state:{rating}}])]);
   assert.equal((await db.query("select state->'rating' as rating from public.library_entries where media_type='movie' and tmdb_id=1")).rows[0].rating,rating);
  }
  for(const rating of [0,0.25,3.25,5.5,'4.5'])await assert.rejects(db.query('select public.sync_library_entries($1::jsonb)',[JSON.stringify([{...patch[0],expected_user:a,state:{rating}}])]),/valid_state/);
  await db.query('select public.sync_library_entries($1::jsonb)',[JSON.stringify([{media_type:'tv',tmdb_id:42,expected_user:a,item:{id:42,type:'tv',title:'Progress'},state:{tracking:true,ep_1_1:true}}])]);
  await db.query('select public.sync_library_entries($1::jsonb)',[JSON.stringify([{media_type:'tv',tmdb_id:42,expected_user:a,state:{ep_1_2:true}}])]);
  assert.deepEqual((await db.query('select state from public.library_entries where media_type=\'tv\' and tmdb_id=42')).rows[0].state,{tracking:true,ep_1_1:true,ep_1_2:true});
  await assert.rejects(db.query('select public.sync_library_entries($1::jsonb)',[JSON.stringify([{media_type:'tv',tmdb_id:42,expected_user:a,state:{ep_1_2:'yes'}}])]),/valid_state/);
  await assert.rejects(db.query('select public.sync_library_entries($1::jsonb)',[JSON.stringify([{media_type:'tv',tmdb_id:42,expected_user:a,state:{ep_0_2:true}}])]),/valid_state/);
  // Preference snapshots remain owner-scoped, bounded, and inaccessible anonymously.
  const personalSnapshot=JSON.stringify({personal:{services:['prime'],favorites:['NHL:Dallas Stars'],only:true},dashboard:['tonight','continue'],browse:{hideWatched:true}});
  await asUser(a);
  await db.query('insert into public.account_preferences(user_id,services,personalization) values ($1,$2::jsonb,$3::jsonb) on conflict(user_id) do update set personalization=excluded.personalization',[a,'["prime"]',personalSnapshot]);
  assert.deepEqual((await db.query('select personalization from public.account_preferences where user_id=$1',[a])).rows[0].personalization,JSON.parse(personalSnapshot));
  await assert.rejects(db.query('update public.account_preferences set personalization=$1::jsonb where user_id=$2',['[]',a]),/account_preferences_personalization_size/);
  await asUser(b);
  assert.equal((await db.query('select personalization from public.account_preferences where user_id=$1',[a])).rows.length,0);
  assert.equal((await db.query('update public.account_preferences set personalization=$1::jsonb where user_id=$2 returning *',['{}',a])).rows.length,0);
  await assert.rejects(db.query('insert into public.account_preferences(user_id,personalization) values ($1,$2::jsonb)',[a,'{}']),/row.level security|duplicate key/i);
  await db.exec('reset role;set role anon');
  await assert.rejects(db.exec('select personalization from public.account_preferences'),/permission denied/);
  await assert.rejects(db.exec('select * from public.library_entries'),/permission denied/);
  await assert.rejects(reserve(a),/permission denied/);
  await assert.rejects(db.exec('select public.claim_ai_pick()'),/permission denied/);
  await assert.rejects(db.query('select public.sync_library_entries($1::jsonb)',[JSON.stringify(patch.map(x=>({...x,expected_user:a})))]),/permission denied/);
 }finally{await db.close();}
});
