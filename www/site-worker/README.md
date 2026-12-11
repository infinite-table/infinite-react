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
master, deploys a branch `v<major>` as the docs of that major (below), and
makes a preview of every other branch:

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

## The docs of each major

infinite-table.com has the docs of the latest major. Each older one, from 11
on (`../docsVersions.json`), has its own site: `v11.infinite-table.com`,
`v12.infinite-table.com`...

- **What it is.** The branch `v<major>`, at the last release of that major:
  the commit the release workflow pushes ("SHIP IT") with the version in
  `source/package.json`. The site compiles `source/src`, so its demos run
  that version.
- **How it is built.** On a branch `v<major>`, the workflow builds the site
  with `DOCS_ARCHIVED_MAJOR=<major>` and runs `pnpm run deploy:archive`.
  That deploys the Worker `infinite-table-site-v<major>`, from
  `wrangler.archive.jsonc`, on the custom domain `v<major>.infinite-table.com`.
  The first deploy of a major creates both; Cloudflare adds the DNS record
  and the certificate.
- **What it has.** Its docs, for every framework, with their Markdown, the
  `llms.md` indexes and the demos (`prepare-assets.mjs --archive`):
  - Every other page redirects to the same address on the latest site. That
    covers the home pages, pricing, the blog, Studio and the agent skill.
  - The home of each framework (`/`, `/vue`) opens its docs.
  - A banner says which version it is and links to the same page in the
    latest docs.
  - Search engines don't index it, and each docs page sends a
    `Link: <latest page>; rel="latest-version"` header.
  - There is no search: its index has the latest docs only.
- **The version picker** in the docs header opens the same page in another
  version (`?from=v12`). When that version doesn't have the page, its
  Worker opens the nearest page above it and says so (`&missing=`). On an
  older site, a docs page the latest site has and this one doesn't (asked
  for directly) goes to the latest site, which says it came later. Its
  Markdown is a 404 that says so, for the agents.
- **`/versions.json`** on the latest site lists the majors and their sites.
  The older sites read it, so their pickers list the majors after them.
  `/version.json` on every site is its own version.
- **`infinite-table.com/v<major>/<path>`** redirects to that page in that
  major's docs: the same site for the latest major, `v<major>.` for an older
  one, and the release notes before 11. It is a 302, because the target of
  the latest major changes when the next one comes out.

### When a major is released

The release workflow makes the branch of the major before it, at its last
release, and starts its website build:

```bash
node scripts/archive-docs-major.mjs --previous --create --deploy
```

By hand, for any major: `node scripts/archive-docs-major.mjs 11` says which
commit it would be, and `--create` makes the branch.

A fix to the docs of an older major is a commit on its branch: each push
redeploys that site. `DOCS_ARCHIVED_MAJOR=11 pnpm run dev:archive` serves an
archive build (`../out`) locally.
