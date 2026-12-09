# infinite-table.com on Cloudflare

A Cloudflare Worker that serves the static export of the site (`../out`).
Cloudflare answers with the files and the redirects by itself. The code in
`src/index.ts` runs only for the URLs that have neither:

- a docs page without a Vue or Angular version goes to the React one;
- a URL with capitals goes to the lowercase page, as on Netlify;
- `/.netlify/functions/*`, the paths the functions had on Netlify:
  `json-server` (the demo data) goes to the data server,
  `data.infinite-table.com`, and `on-paddle-subscription` and `email-license`
  to the license Worker (`../license-worker`);
- everything else gets the 404 page.

`prepare-assets.mjs` copies `../out` to `./dist` and writes Cloudflare's
`_redirects` (from Netlify's, in `../public/_redirects`) and `_headers`. It
fails when a redirect would hide a page that exists: Cloudflare, unlike
Netlify, applies redirects to those as well.

```bash
pnpm dev      # serve ../out locally (build the site first)
pnpm test     # a small site, served by wrangler
pnpm run deploy
pnpm run preview   # of the current branch
```

Deploying needs the Cloudflare account: copy `.env.example` to `.env` and put
its id in `CLOUDFLARE_ACCOUNT_ID` (in CI, set it in the environment, next to
`CLOUDFLARE_API_TOKEN`).

The "Rebuild website" workflow runs the tests on every branch. It deploys
master, and makes a preview of every other branch:

- The preview of `feat/x` is at `https://feat-x.previews.infinite-table.com`.
  The "View deployment" button of the pull request opens it.
- The next push to the branch updates it.
- Nobody has to delete previews: over Cloudflare's limit, the one with the
  oldest deploy goes.
- A preview gets its demo data and licenses from the same places as the live
  site.
- The address is a custom domain of this Worker that is only for previews.
  Wrangler replaces the Worker's domains on every deploy, so it has to stay in
  `wrangler.jsonc`.

The Worker answers for `infinite-table.com` through a route, so the domain
keeps its DNS record: while the record is proxied, visitors get the Worker.
`www` is redirected to the main address by a redirect rule of the zone, and
http to https by its "Always Use HTTPS" setting.

`next.infinite-table.com` is the test address. `_headers` keeps it, and only
it, out of search engines.
