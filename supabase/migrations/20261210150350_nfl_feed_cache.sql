create table public.sports_nfl_snapshots (
  source text not null check (source in ('coverage', 'insider', 'awful', 'refresh')),
  snapshot_at timestamptz not null,
  retrieved_at timestamptz not null,
  payload jsonb not null,
  primary key (source, snapshot_at)
);

alter table public.sports_nfl_snapshots enable row level security;
revoke all on public.sports_nfl_snapshots from public, anon, authenticated;
grant select, insert, update, delete on public.sports_nfl_snapshots to service_role;

create function public.store_sports_nfl_snapshot(
  p_source text, p_snapshot_at timestamptz, p_retrieved_at timestamptz, p_payload jsonb
) returns void
language sql security invoker set search_path = ''
as $$
  insert into public.sports_nfl_snapshots as snapshots (source, snapshot_at, retrieved_at, payload)
  values (p_source, p_snapshot_at, p_retrieved_at, p_payload)
  on conflict (source, snapshot_at) do update set
    retrieved_at = excluded.retrieved_at,
    payload = excluded.payload
  where snapshots.retrieved_at < excluded.retrieved_at;

  delete from public.sports_nfl_snapshots
  where source = p_source and snapshot_at < now() - interval '30 days';
$$;

revoke all on function public.store_sports_nfl_snapshot(text, timestamptz, timestamptz, jsonb) from public, anon, authenticated;
grant execute on function public.store_sports_nfl_snapshot(text, timestamptz, timestamptz, jsonb) to service_role;
