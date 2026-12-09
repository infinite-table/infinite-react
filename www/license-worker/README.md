# Infinite Table licenses

A Cloudflare Worker that makes licenses, at the paths the functions had on
Netlify:

- `/.netlify/functions/on-paddle-subscription` is Paddle's webhook. A
  `subscription_payment_succeeded` alert that Paddle signed makes a license
  for the owner and the number of developers that the checkout passed on
  (`passthrough`). The license is saved to Airtable and emailed to the
  buyer. Other alerts get a 200 and make nothing, and anything without
  Paddle's signature gets a 403.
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
npm test          # the Worker on wrangler, with Airtable and Resend faked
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
| `RESEND_API_KEY` | a Resend key that can only send, from `mail.infinite-table.com` |
| `NEXT_PUBLIC_SECURITY_CHECK` | the secret that `email-license` needs |

## The license email

`src/license-email.ts` has the email: the subject, an HTML and a text
version, with the key, the number of developers, the end date and how to use
the key. Change the wording there, run `npm test`, and deploy.

Resend (resend.com) sends it from `licenses@mail.infinite-table.com`
(`LICENSE_EMAIL_FROM` in `wrangler.jsonc`); replies go to
`admin@infinite-table.com` (`LICENSE_EMAIL_REPLY_TO`). The domain is verified
in Resend with four DNS records under `mail.infinite-table.com`, in
Cloudflare: don't remove them. Resend > Emails shows every email and whether
it was delivered; the Worker logs its id.

A failed send is tried 3 times. Paddle's alert id is the idempotency key, so
an alert that Paddle sends again doesn't email the buyer twice.

## Checking the live webhook

Never send it a `subscription_payment_succeeded` alert to test it: it makes a
real license and emails it. A simulated `subscription_created` alert from
Paddle's dashboard has to get a 200 with "Not a subscription_payment_succeeded
alert", which shows that Paddle's signatures pass. A request without a
signature has to get a 403.

The Worker logs every license it makes (owner and number of developers, not
the key) and every refusal: Workers & Pages > `infinite-table-license` > Logs.
