# infinite-table.com API

A Cloudflare Worker with a D1 database. For now it keeps the Studio grids
that signed-in visitors save (`src/grids.ts`). The site calls it with the
visitor's Clerk session token (`src/auth.ts`).

| Request             | Who                                     | What                                                        |
| ------------------- | --------------------------------------- | ----------------------------------------------------------- |
| `GET /grids`        | signed in                               | the visitor's grids, newest first, with a `preview` of each |
| `POST /grids`       | signed in                               | save `{ name, spec }`; a new grid is private                |
| `GET /grids/:id`    | the owner; anyone with the id if shared | one grid with its spec, `owned` and `shared`                |
| `PUT /grids/:id`    | the owner                               | change `{ name?, spec?, shared? }`                          |
| `DELETE /grids/:id` | the owner                               | delete it                                                   |

A grid is private until its owner shares it (`shared: true`). Anyone else
gets the same 404 for a private grid as for a missing one. Sharing it or
making it private again doesn't change its `updatedAt`.

The limits are 1 MB per grid (pasted rows are saved with it) and 100 grids
per account (`MAX_GRIDS_PER_USER`).

## Local

```bash
cp .dev.vars.example .dev.vars   # then put in CLERK_SECRET_KEY (it is in ../.env.local)
pnpm dev                         # local D1 + the Worker on http://localhost:8787
```

The site finds the API through `NEXT_PUBLIC_SITE_API_URL=http://localhost:8787`
in `www/.env.local`.

`pnpm test` runs the API against `wrangler dev --local` with a fresh database,
signing its own session tokens (no Clerk instance needed). `pnpm typecheck`
checks the types.

## Deploy

The Worker is `infinite-table-api`, at `https://api.infinite-table.com`, with
the D1 database `infinite-table-accounts`.

```bash
cp .env.example .env   # once: put in CLOUDFLARE_ACCOUNT_ID
pnpm run migrate       # when there is a new file in migrations/
pnpm run deploy
```

- A site change that needs a new API goes out last: apply the migration,
  deploy the Worker, then merge. A push to master deploys the site (the
  "Rebuild website" workflow, whose branch previews also use this API), and
  nothing deploys the Worker or migrates D1.
- The Cloudflare account is not in `wrangler.jsonc`: wrangler reads
  `CLOUDFLARE_ACCOUNT_ID` from the untracked `.env`, so a deploy with the
  wrong login fails instead of landing in another account.
- The `workers.dev` address stays off (`workers_dev: false`).
- The Worker verifies session tokens with one of two secrets
  (`pnpm wrangler secret put <name>`):
  - `CLERK_JWT_KEY`, the Clerk instance's public key, which needs no call to
    Clerk. Take it from the instance's JWKS
    (`https://<frontend api>/.well-known/jwks.json`): either the key as a PEM
    (`-----BEGIN PUBLIC KEY-----`) or its modulus alone (the `n` value). The
    Worker reads the key itself, for any RSA size: `@clerk/backend`'s own PEM
    reader only fits 2048-bit keys, and the production instance signs with
    3072 bits.
  - or `CLERK_SECRET_KEY`.
- The site finds the API through the `NEXT_PUBLIC_SITE_API_URL` secret of the
  "Rebuild website" workflow.
