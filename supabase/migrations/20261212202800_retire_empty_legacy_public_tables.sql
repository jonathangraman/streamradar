-- Retire unused legacy tables, including on clean installs where they do not exist.
do $$
declare t text;
begin
 foreach t in array array['watchlist','seen_it','ratings','recs'] loop
  if to_regclass('public.'||t) is not null then
   execute format('revoke all privileges on table public.%I from public, anon, authenticated',t);
   execute format('drop policy if exists "allow anon" on public.%I',t);
  end if;
 end loop;
end $$;
