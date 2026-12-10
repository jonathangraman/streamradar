# StreamRadar release and quota operations

## Release checks

The `Release validation / full-regression` workflow runs unit/database tests, build, version check, and Chromium regression tests on main and PRs to main. Configure this check as required on the main branch in GitHub (or the appropriate Vercel deployment check) before relying on it as a mandatory gate. Do not bypass failing checks.

After merging, the workflow polls the public `/version.json` for the exact commit and tests the manifest, Tonight, Trending, and sports feeds. The deployment verification reports failure if Vercel serves an older build. If the Git integration fails to trigger, use Vercel's Deployments UI to create a production deployment of the exact reviewed main commit, not an unreviewed preview. Confirm READY and the production version. Git webhook repair is a separate task if automatic deployment continues to fail.

## Public API protection

The server-side guard applies a fixed-window per-client limit and an instance-wide ceiling (8 times the client limit). It uses the Vercel-provided client IP only on Vercel and hashes the IP in memory with an instance-local salt. No raw IP, search query, authorization token, or request body is written to its metrics. HTTP 429 responses are not cacheable and include Retry-After.

These counters are **per warm serverless instance**, not distributed or durable. CDN cache hits bypass origin guards, and cold starts or scaling reset them. They are a backstop, not a guarantee of total provider quota protection. The normal 156-request cold Home benchmark informed the initial 360/minute catalog allowance.

For global perimeter protection, restore Vercel Firewall access and review existing rules first. Suggested initial rule: path starts with /api/, production environment, fixed window 60 seconds, IP key, 600 requests per window, rate limit with HTTP 429. Observe rule traffic and adjust against actual users and shared NAT networks. Verify plan limits and pricing before enabling; do not add paid infrastructure automatically. Do not replace existing firewall rules. Keep the local guard even after enabling the WAF.

Vercel runtime logs: filter event names `streamradar_api_usage` (completed per-instance minute buckets), `streamradar_api_rate_limit` (first rejection per endpoint/minute), and `streamradar_ai_usage` (actual reported token counts when available). These are operational diagnostics, not complete billing records. Aggregate monitoring and retention depend on the hosting plan; no new logging service was added.

## AI spending controls

Existing deployed Supabase function `streamradar_ai.claim_ai_pick()` uses a locked UTC-month row to reserve at most 200 generation attempts globally per month and enforces a 30-second per-user cooldown. The API validates authentication, catalog candidates and the prompt before claiming a quota slot. It fails closed when the quota cannot be claimed. No retry of model generation; output capped at 1,400 tokens. The JSON user prompt is limited to 20,000 UTF-8 bytes, with history and descriptions shortened if necessary. System instructions and structured-output overhead are separate.

The pinned Claude Haiku 5.5 model currently costs $0.10 per million input tokens and $0.50 per million output tokens for prompts up to 100,000 tokens. At an illustrative 25,000 input and 1,400 output tokens per generation, 200 generations would be approximately $0.64 per month, excluding other services and pricing changes. This is an estimate, **not a provider-enforced dollar ceiling**. Configure an Anthropic workspace spend limit separately if a strict dollar ceiling is required. No provider spend settings or live database quotas were changed.

Set the server-only environment variable `AI_PICKS_ENABLED=false` and redeploy to stop model generation without changing the regular recommendation feature. The existing code policy also supports disabling AI. Never expose the Anthropic key or a privileged Supabase key in the browser.

## Outstanding before release

- Confirm required PR checks are enabled in repository settings.
- Confirm Vercel Git integration creates new deployments automatically; the previous production commit required manual deployment.
- Restore Firewall permissions and verify a distributed rate limit.
- Confirm Anthropic workspace spend limits independently of the app's 200-call limit.
