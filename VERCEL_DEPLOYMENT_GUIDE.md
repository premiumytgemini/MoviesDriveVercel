# Vercel Deployment Guide and Troubleshooting

## 1. Deployment Checklist
1. Repository is pushed to GitHub.
2. Vercel project imported from GitHub.
3. Framework preset is **Other** (not Express).
4. Root directory is `./` (repo root).
5. Build and Output overrides are disabled (defaults/blank).
6. Deployment completes without build/runtime import errors.
7. Runtime region is `sin1` (configured in `vercel.json`).

## 1.1 If You See `functions` + `builds` Error
Error text:
`The functions property cannot be used in conjunction with the builds property.`

Resolution:
1. Ensure your latest `vercel.json` is deployed and does **not** contain `builds`.
2. Keep modern config only: `functions` + rewrites + headers.
3. Redeploy from latest commit.
4. If Vercel cached previous settings, trigger a fresh deploy after syncing project settings.

## 2. Required URL Checks
After each deploy, verify:

```bash
curl "https://<deployment>/manifest.json"
curl "https://<deployment>/health"
curl "https://<deployment>/stream/movie/tt32820897.json"
curl "https://<deployment>/stream/series/tt14186672:1:1.json"
```

Expected results:
- Manifest endpoint returns JSON with `id`, `name`, `resources`.
- Health endpoint returns `status: ok`.
- Stream endpoints return JSON with `streams` array.

If `manifest` and `health` are OK but `streams` are empty, this is usually an upstream runtime issue, not a build issue.

## 3. CORS Validation
Stremio clients need permissive CORS. Confirm response headers include:
- `Access-Control-Allow-Origin: *`
- `Access-Control-Allow-Methods: GET, POST, OPTIONS`

Headers are configured in `vercel.json`.

## 4. Function Timeout Considerations
This addon may follow multi-hop redirects (HubCloud chains), so requests can be slow.

Current config:
- `vercel.json` sets `functions["api/index.js"].maxDuration = 60`.

If you still see timeouts:
1. Increase timeout if your Vercel plan allows it.
2. Reduce upstream retries and request timeout variables.
3. Validate upstream host latency from Vercel logs.

## 5. Upstream Availability
If sources like MoviesDrive/HubCloud are down or blocked, deployment can still be healthy while streams are empty.

Use these checks:
1. `health` and `manifest` work = deployment is healthy.
2. `streams: []` with no server crash = likely upstream issue.
3. Check runtime logs in Vercel for fetch failures/timeouts.

## 5.1 Upstream Failover Configuration
The scraper now supports base failover in production:
- primary: `MOVIESDRIVE_API`
- fallbacks: `MOVIESDRIVE_API_FALLBACKS` (comma-separated)
- dynamic list: `API_CONFIG_URL` (optional JSON config with `moviesdrive` key)
- staged search strategy (same host):
  1. `searchapi.php`
  2. WordPress REST fallback `/wp-json/wp/v2/posts?search=<imdbId>`

Set these in Vercel if your primary base is blocked from a region.

## 5.2 Protected Debug Endpoint
Enable by setting `DEBUG_TOKEN`.

Request examples:
```bash
curl "https://<deployment>/debug/upstream/tt32820897?token=<DEBUG_TOKEN>"
curl "https://<deployment>/debug/upstream/tt14186672?season=1&token=<DEBUG_TOKEN>"
```

Behavior:
- missing/invalid token -> `401`
- `DEBUG_TOKEN` not set -> `404`
- valid token -> returns candidate bases, attempt classifications, selected base, and failure reason

## 6. GitHub Actions Behavior
CI is configured as checks-only:
- install
- entrypoint import check
- syntax checks
- unit tests

Deployment is handled by Vercel Git Integration, not by GitHub Action deploy secrets.

## 7. Local Pre-Deploy Validation
Run before pushing:

```bash
npm ci
npm run check:vercel-entry
node --check src/index.js
node --check api/index.js
node --test tests/*.test.js
node test-vercel-local.js
```

If these pass, GitHub-import deployment should be stable.

## 8. Vercel UI Settings (Current Screen Mapping)
For the screen with Application Preset, Root Directory, Build and Output Settings, Environment Variables:
1. Application Preset: choose **Other**.
2. Root Directory: keep `./`.
3. Build and Output Settings: leave as default/disabled.
4. Environment Variables: optional overrides only:
   - `MOVIESDRIVE_API`
   - `MOVIESDRIVE_API_FALLBACKS`
   - `API_CONFIG_URL`
   - `CACHE_TTL`
   - `REQUEST_TIMEOUT`
   - `MAX_CONCURRENT_REQUESTS`
   - `DEBUG_TOKEN`
5. Click **Deploy**.
