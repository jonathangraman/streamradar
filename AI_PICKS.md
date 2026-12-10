# Optional AI picks

For You has separate **Refresh picks** and **Get AI picks** actions. AI is opt-in
per refresh and requires a signed-in account with at least three rated/saved titles.
The regular recommendation algorithm remains available on failure or exhaustion.

The browser supplies up to 24 real candidate IDs after applying its existing
type/genre/year/subscription filters. The server verifies the Supabase access
token, reads that owner's library under RLS, and independently loads English,
released, US subscription titles from TMDB. Up to 64 recent saved titles/ratings
and bounded candidate descriptions go to the model; email, user ID, auth tokens
and API credentials do not. The model can only select candidate keys, with short
reasons. Both server and client reject duplicates or unknown selections. Reasons
are escaped as text; streaming information is retained from catalog verification.
Account changes discard in-flight results. Pending library edits must sync first.

## OpenAI configuration

Save `OPENAI_API_KEY` as a server-only Vercel Secret for Production and redeploy.
The server uses `@ai-sdk/openai` with OpenAI's Responses API and the
`gpt-6-luna` model. The request disables response storage and reasoning and
caps output at 1,400 tokens. It uses no tools, retries, or fallback models.
`GET /api/ai-picks` reports provider, configured, and enabled status without
calling OpenAI. The app's usage limits cap attempts. OpenAI billing is managed
in the OpenAI project.

Apply `20261020192014_private_ai_picks_limits.sql` before enabling AI. Atomic
PostgreSQL limits retain a 30-second cooldown and 200 attempts for the entire
application per UTC month. The owner removed the per-person daily cap through
20261020195920_remove_ai_daily_limit.sql; usage counts remain informational. Failed generation
attempts also count. Only quota counters are stored, in the unexposed
`streamradar_ai` schema with RLS and no direct user table grants. For a rolling deployment:

1. Apply `20261210175630_server_only_ai_quota.sql` to add the service-role-only reservation.
2. Confirm `SUPABASE_AI_SECRET_KEY` is configured for the Auth project, or confirm that
   the existing Sports server credential uses that same project. Deploy the app and
   verify a signed-in AI request succeeds.
3. Apply `20261210180342_retire_browser_ai_quota.sql` to revoke the old browser-callable
   reservation, then verify anonymous and signed-in roles lack execute privileges.

The endpoint verifies the viewer before making a reservation. It supplies a retry
time only for the per-viewer cooldown.

## Verification

`node --test test/ai-picks.test.js test/database.test.js test/library-sync.test.js`
checks authentication, per-owner history, no identity in model prompts, invalid
input/output, insufficient history/configuration, safe failures, real PostgreSQL quota
limits, owner isolation and sync behavior. No live model credits are spent by tests.
`npm run build` builds public assets without server code or AI credentials.
Mobile (390px) and desktop layouts were checked in the browser.
