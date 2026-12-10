-- Additive: also reconstruct the account preference table in clean installs.
create table if not exists public.account_preferences (
 user_id uuid primary key references auth.users(id) on delete cascade,
 services jsonb not null default '[]'::jsonb check (jsonb_typeof(services)='array' and octet_length(services::text)<=12000),
 updated_at timestamptz not null default now()
);
alter table public.account_preferences enable row level security;
revoke all on public.account_preferences from public, anon;
grant select, insert, update on public.account_preferences to authenticated;
do $$
begin
 if not exists (select 1 from pg_policies where schemaname='public' and tablename='account_preferences' and policyname='own_preferences_read') then
  create policy own_preferences_read on public.account_preferences for select to authenticated using ((select auth.uid())=user_id);
 end if;
 if not exists (select 1 from pg_policies where schemaname='public' and tablename='account_preferences' and policyname='own_preferences_insert') then
  create policy own_preferences_insert on public.account_preferences for insert to authenticated with check ((select auth.uid())=user_id);
 end if;
 if not exists (select 1 from pg_policies where schemaname='public' and tablename='account_preferences' and policyname='own_preferences_update') then
  create policy own_preferences_update on public.account_preferences for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
 end if;
end $$;
alter table public.account_preferences add column if not exists personalization jsonb;
alter table public.account_preferences add constraint account_preferences_personalization_size
 check (personalization is null or (jsonb_typeof(personalization)='object' and octet_length(personalization::text)<=12000));
