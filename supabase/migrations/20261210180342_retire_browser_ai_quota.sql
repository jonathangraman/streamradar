-- Apply after the app deploys with reserve_streamradar_ai.
revoke execute on function public.claim_ai_pick() from public,anon,authenticated;
revoke execute on function streamradar_ai.claim_ai_pick() from public,anon,authenticated;
