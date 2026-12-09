# Devops setup

The website (`www`) is a static Next.js export, served by a Cloudflare Worker
(`www/site-worker`). The "Rebuild website" workflow builds it, deploys master
to infinite-table.com, and gives every other branch a preview at
`<branch>.previews.infinite-table.com`. See `www/site-worker/README.md`.

The paths under `/.netlify/functions/` keep the names they had when the site
was on Netlify, because Paddle's webhook and the docs demos call them:

- `json-server/*` is the data of the demos. The site Worker passes it on to
  `data.infinite-table.com`, the data server in `data-server/`, which runs
  `www/functions/json-server/json-server.js`. Locally:
  `pnpm -C www run serve:data`.
- `on-paddle-subscription` (Paddle's webhook) and `email-license` make
  licenses: the Worker in `www/license-worker`, deployed by hand (see its
  README).

The API that Studio saves to is the Worker in `www/worker`.
