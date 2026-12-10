-- Additive only: preserve existing preference rows and owner-only RLS policies.
alter table public.account_preferences
  add column if not exists personalization jsonb;
alter table public.account_preferences
  add constraint account_preferences_personalization_size
  check (personalization is null or
    (jsonb_typeof(personalization) = 'object' and octet_length(personalization::text) <= 12000));
