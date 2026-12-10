-- Retain the existing counters and limits. The new reservation is server-only.
create function public.reserve_streamradar_ai(viewer_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 stamp timestamptz:=clock_timestamp();
 utc_day date:=(stamp at time zone 'UTC')::date;
 utc_month date:=date_trunc('month',stamp at time zone 'UTC')::date;
 used streamradar_ai.ai_pick_usage;
 total integer;
 retry_seconds integer;
begin
 if viewer_id is null then raise exception 'Viewer required' using errcode='22023'; end if;
 insert into streamradar_ai.ai_pick_month values(utc_month,0) on conflict do nothing;
 select calls into total from streamradar_ai.ai_pick_month where month=utc_month for update;
 if total>=200 then return jsonb_build_object('status','monthly_limit'); end if;
 insert into streamradar_ai.ai_pick_usage values(viewer_id,utc_day,0,'1970-01-01') on conflict do nothing;
 select * into used from streamradar_ai.ai_pick_usage where user_id=viewer_id for update;
 stamp:=clock_timestamp();
 if used.last_call+interval '30 seconds'>stamp then
  retry_seconds:=ceil(extract(epoch from (used.last_call+interval '30 seconds'-stamp)))::integer;
  return jsonb_build_object('status','cooldown','retryAfter',retry_seconds);
 end if;
 update streamradar_ai.ai_pick_usage set day=utc_day,calls=case when used.day=utc_day then used.calls+1 else 1 end,last_call=stamp where user_id=viewer_id;
 update streamradar_ai.ai_pick_month set calls=calls+1 where month=utc_month;
 return jsonb_build_object('status','allowed');
end $$;

revoke execute on function public.reserve_streamradar_ai(uuid) from public,anon,authenticated;
grant execute on function public.reserve_streamradar_ai(uuid) to service_role;
