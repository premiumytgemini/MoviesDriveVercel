# Vercel Deployment (GitHub Integration)

This project is configured for direct GitHub-to-Vercel deployment.

## Goal
Import repository in Vercel and click Deploy. No manual server process needed.

## Preconfigured Files
- `api/index.js`: serverless entrypoint adapter
- `src/index.js`: exports Express app and only listens when run directly
- `vercel.json`: modern config (`functions` + rewrites/headers, no legacy `builds`)
- `vercel.json` also sets `"framework": null` so Vercel treats this as **Other**
- `vercel.json` pins runtime region to `sin1` for better upstream reachability

## Deploy Steps
1. Push code to GitHub branch (typically `main`).
2. Open Vercel dashboard.
3. Click **Add New Project**.
4. Import `premiumytgemini/moviesdrive-stremio`.
5. Configure:
   - Framework Preset: **Other** (if currently set to Express, switch to Other)
   - Root Directory: `./`
   - Build and Output Settings: keep overrides disabled (leave empty/default)
6. Click **Deploy**.

## Common Deploy Error
If Vercel shows:
`The functions property cannot be used in conjunction with the builds property`

Then your project is reading an old config. This repo now uses modern config only.
1. Ensure latest commit with updated `vercel.json` is pushed.
2. Redeploy from latest commit.
3. If needed, trigger a fresh deployment in Vercel after syncing settings.

## Recommended Environment Variables (Optional)
- `MOVIESDRIVE_API=https://new1.moviesdrive.surf`
- `MOVIESDRIVE_API_FALLBACKS=https://new2.moviesdrive.surf,https://new3.moviesdrive.surf`
- `API_CONFIG_URL=https://example.com/providers.json`
- `CACHE_TTL=7200`
- `REQUEST_TIMEOUT=15000`
- `MAX_CONCURRENT_REQUESTS=5`
- `DEBUG_TOKEN=<strong-random-token>`

## Runtime vs Build Logs
- Build logs validate install/build only.
- Stream extraction failures appear in runtime function logs.
- If `manifest`/`health` work but streams are empty, check runtime logs and use debug probe below.
- Search now uses staged direct-host fallback:
  1. `searchapi.php` (primary)
  2. `/wp-json/wp/v2/posts?search=<imdbId>` on the same base host

## Protected Upstream Debug Probe
Only available when `DEBUG_TOKEN` is set.

```bash
curl "https://<deployment>/debug/upstream/tt32820897?token=<DEBUG_TOKEN>"
curl "https://<deployment>/debug/upstream/tt14186672?season=1&token=<DEBUG_TOKEN>"
```

## Post-Deploy Smoke Test
```bash
curl "https://<deployment>/manifest.json"
curl "https://<deployment>/health"
curl "https://<deployment>/stream/movie/tt32820897.json"
curl "https://<deployment>/stream/series/tt14186672:1:1.json"
```

## Stremio Install URL
Use this in Stremio:

`https://<deployment>/manifest.json`
