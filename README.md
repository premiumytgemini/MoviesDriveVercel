# MoviesDrive Stremio Addon

Stremio addon for MoviesDrive streams (movies + series), including multi-resolution extraction and HubCloud chain resolution.

## Requirements
- Node.js `20+`
- npm `9+`

## Local Run
```bash
npm ci
npm start
```

Server defaults:
- Base URL: `http://localhost:27828`
- Manifest: `http://localhost:27828/manifest.json`

## Endpoints
- `GET /manifest.json`
- `GET /health`
- `GET /stream/:type/:id.json`
- `GET /subtitles/:type/:id.json`
- `GET /catalog/:type/:id.json`
- `GET /meta/:type/:id.json`
- `GET /debug/upstream/:imdbId` (token-protected, optional)

Examples:
- Movie: `/stream/movie/tt32820897.json`
- Series tuple format: `/stream/series/tt14186672:1:1.json`

## One-Click Vercel Deployment (GitHub Integration)
1. Push this repo to GitHub.
2. In Vercel, click **Add New Project**.
3. Import `premiumytgemini/moviesdrive-stremio`.
4. Framework Preset: **Other** (not Express).
5. Root Directory: `./` (repository root).
6. Build and Output Settings: keep defaults/disabled.
7. Click **Deploy**.

No manual server start command is required on Vercel.
Runtime region is pinned to `sin1` in `vercel.json`.

If Vercel shows:
`The functions property cannot be used in conjunction with the builds property`
make sure the latest `vercel.json` is deployed (this repo uses modern config without `builds`) and redeploy from latest commit.

## Environment Variables
Optional (safe defaults exist):
- `MOVIESDRIVE_API` (default: `https://new1.moviesdrive.surf`)
- `MOVIESDRIVE_API_FALLBACKS` (comma-separated fallback bases)
- `API_CONFIG_URL` (optional JSON config URL for dynamic API bases)
- `CACHE_TTL` (default: `3600`)
- `REQUEST_TIMEOUT` (default: `10000`)
- `USER_AGENT`
- `DEBUG_TOKEN` (enables `/debug/upstream/:imdbId`)

For Vercel, set them in **Project Settings > Environment Variables** if you need overrides.

## Runtime Diagnostics
Build logs only confirm packaging. Upstream scraping failures show in runtime logs and diagnostics.
Search uses direct-host staged fallback: `searchapi.php` first, then `/wp-json/wp/v2/posts?search=<imdbId>` on the same base.

Protected debug probe (only when `DEBUG_TOKEN` is set):
```bash
curl "https://<deployment>/debug/upstream/tt32820897?token=<DEBUG_TOKEN>"
curl "https://<deployment>/debug/upstream/tt14186672?season=1&token=<DEBUG_TOKEN>"
```

## Quick Verification After Deploy
Replace `<deployment>` with your Vercel URL:

```bash
curl "https://<deployment>/manifest.json"
curl "https://<deployment>/health"
curl "https://<deployment>/stream/movie/tt32820897.json"
curl "https://<deployment>/stream/series/tt14186672:1:1.json"
```

Expected:
- `manifest.json` returns valid addon manifest
- `health` returns `{"status":"ok",...}`
- stream endpoints return `{"streams":[...]}` (may be empty if upstream source is unavailable)
