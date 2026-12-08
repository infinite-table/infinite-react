# infinite-table.com on Cloudflare

A Cloudflare Worker that serves the static export of the site (`../out`).
Cloudflare answers with the files and the redirects by itself. The code in
`src/index.ts` runs only for the URLs that have neither:

- a docs page without a Vue or Angular version goes to the React one;
- a URL with capitals goes to the lowercase page, as on Netlify;
- `/.netlify/functions/*` is passed on to Netlify, where `../functions` runs;
- everything else gets the 404 page.

`prepare-assets.mjs` copies `../out` to `./dist` and writes Cloudflare's
`_redirects` (from Netlify's, in `../public/_redirects`) and `_headers`. It
fails when a redirect would hide a page that exists: Cloudflare, unlike
Netlify, applies redirects to those as well.

```bash
pnpm dev      # serve ../out locally (build the site first)
pnpm test     # a small site, served by wrangler
pnpm run deploy
```

Deploying needs the Cloudflare account: copy `.env.example` to `.env` and put
its id in `CLOUDFLARE_ACCOUNT_ID` (in CI, set it in the environment, next to
`CLOUDFLARE_API_TOKEN`).

The "Rebuild website" workflow runs the tests on every branch and deploys
master.

The Worker answers for `infinite-table.com` through a route, so the domain
keeps its DNS record: while the record is proxied, visitors get the Worker.
`www` is redirected to the main address by a redirect rule of the zone, and
http to https by its "Always Use HTTPS" setting.

`next.infinite-table.com` is the test address. `_headers` keeps it, and only
it, out of search engines.
