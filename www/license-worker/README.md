# Infinite Table licenses

A Cloudflare Worker that makes licenses, at the paths the functions had on
Netlify:

- `/.netlify/functions/on-paddle-subscription` is Paddle's webhook. A
  `subscription_payment_succeeded` alert that Paddle signed makes a license
  for the owner and the number of developers that the checkout passed on
  (`passthrough`). The license is saved to Airtable and sent to the buyer
  through ConvertKit. Other alerts get a 200 and make nothing, and anything
  without Paddle's signature gets a 403.
- `/.netlify/functions/email-license` makes a license by hand. It needs the
  shared secret. With `action: 'save'`, or without an email address, the
  license is only saved.

The Worker has no address of its own. infinite-table.com's Worker
(`../site-worker`) passes it these two paths through a service binding, so
the webhook's URL in Paddle stays the same. The previews of the branches call
it too.

The license key comes from the private license package, which is written for
Node. On Workers it needs `nodejs_compat`, a `__dirname`, and `src/airtable.cjs`
in place of the `airtable` package (see `wrangler.jsonc`).

## Install, test, deploy

The license package is private: the token of its registry goes in your
`~/.npmrc` (`package-lock.json` has the registry's address). This folder uses
npm, not pnpm, so that installing the repo doesn't need that token.

```bash
npm ci
npm run typecheck
npm test          # the Worker on wrangler, with Airtable and ConvertKit faked
npm run deploy
```

`test/paddle-signature.test.mjs` needs no install, and the "Rebuild website"
workflow runs it. The other tests need the license package, so they only run
here: run them before every deploy.

Deploying needs the Cloudflare account: copy `.env.example` to `.env` and put
its id in `CLOUDFLARE_ACCOUNT_ID`. Nothing deploys this Worker but you.

## Settings

Secrets, set with `npx wrangler secret put <name>`:

| Name | What |
| --- | --- |
| `PADDLE_PUBLIC_KEY` | Paddle's public key (Developer Tools > Public Key): the PEM, or only its base64 |
| `AIRTABLE_API_KEY` | where the licenses are saved |
| `CONVERTKIT_API_KEY`, `CONVERTKIT_FORM_ID`, `CONVERTKIT_TAG_ID` | the email to the buyer |
| `NEXT_PUBLIC_SECURITY_CHECK` | the secret that `email-license` needs |

## Checking the live webhook

Never send it a `subscription_payment_succeeded` alert to test it: it makes a
real license and emails it. A simulated `subscription_created` alert from
Paddle's dashboard has to get a 200 with "Not a subscription_payment_succeeded
alert", which shows that Paddle's signatures pass. A request without a
signature has to get a 403.

The Worker logs every license it makes (owner and number of developers, not
the key) and every refusal: Workers & Pages > `infinite-table-license` > Logs.
