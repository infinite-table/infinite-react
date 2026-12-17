# Infinite Table licenses

A Cloudflare Worker that makes licenses, at the paths the functions had on
Netlify:

- `/.netlify/functions/on-paddle-subscription` is Paddle's webhook. A
  `subscription_payment_succeeded` alert that Paddle signed makes a license
  for the owner and the number of developers that the checkout passed on
  (`passthrough`). The license is saved and emailed to the buyer. Other alerts get a 200 and make nothing, and anything without
  Paddle's signature gets a 403.
- `/.netlify/functions/email-license` makes a license by hand. It needs the
  shared secret. With `action: 'save'`, or without an email address, the
  license is only saved.

The Worker has no address of its own. infinite-table.com's Worker
(`../site-worker`) passes it these two paths through a service binding, so
the webhook's URL in Paddle stays the same. The previews of the branches call
it too.

Every license is saved through `license-store`, a Worker of the same Cloudflare
account that is not in this repo (the service binding `LICENSE_STORE`). It
checks the key's signature and has no address of its own. A license that can't
be saved isn't sent.

The license keys are signed (`src/license.ts`), and only Infinite Table 12.2.0
and later accept them. Before a key is saved or sent, the Worker checks it with
the public key that the grid has, so a wrong signing key makes no license
instead of one that doesn't work.

**Deploy this version only after 12.2.0 is on npm.** Until then no released
version accepts the keys it makes. From 12.2.0 on, the grid accepts no other
keys: the ones made before are not valid any more.

## Install, test, deploy

This folder uses npm, not pnpm, and isn't installed with the repo.

```bash
npm ci
npm run typecheck
npm test          # the Worker on wrangler, with the license store and Resend faked
npm run deploy
```

`test/paddle-signature.test.mjs` needs no install, and the "Rebuild website"
workflow runs it. The other tests need wrangler, so they only run here: run
them before every deploy.

Deploying needs the Cloudflare account: copy `.env.example` to `.env` and put
its id in `CLOUDFLARE_ACCOUNT_ID`. Nothing deploys this Worker but you.

## Settings

Secrets, set with `npx wrangler secret put <name>`:

| Name | What |
| --- | --- |
| `PADDLE_PUBLIC_KEY` | Paddle's public key (Developer Tools > Public Key): the PEM, or only its base64 |
| `SIGNING_KEY_INFINITE` | the Ed25519 private key that signs the licenses: 32 bytes, base64url. Keep a copy somewhere safe: the grid only accepts keys made with it |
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
