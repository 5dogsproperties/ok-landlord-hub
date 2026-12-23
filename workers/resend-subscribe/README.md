# oklandlordhub-subscribe

Cloudflare Worker that accepts `POST /api/subscribe` from OK Landlord Hub and stores the address as a Resend contact. When a segment id is configured, the contact is added to the Resend segment named `ok-landlord-hub`.

The homepage form posts here with progressive enhancement. With JavaScript it sends JSON `{ email, company, source }`. Without JavaScript the browser submits the form fields and the Worker replies with an HTML confirmation.

This directory is source only. The Worker is not deployed yet. Porkbun nameservers for oklandlordhub.com stay unchanged. The signup endpoint is `https://oklandlordhub-subscribe.oklandlordhub.workers.dev/api/subscribe`.

## Request

- `OPTIONS /api/subscribe` for CORS preflight
- `POST /api/subscribe`
- Allowed browser origins: `https://oklandlordhub.com` and `https://www.oklandlordhub.com`
- Honeypot field `company`: a non-empty value is discarded and the Worker returns success without calling Resend
- Contact body sent to Resend: `email`, `unsubscribed: false`, and `segments` containing the configured segment id when one is set
- Existing contacts (`409` or an “already exists” error) are treated as success. The Worker then calls `POST /contacts/{email}/segments/{segment_id}` so a returning address still joins `ok-landlord-hub`

`RESEND_SEGMENT_ID` is the preferred env name. `RESEND_AUDIENCE_ID` is the same segment id for the go-live notes that still use that name. Resend segments replaced audiences; the value is a segment id, not an old audience id.

## Go-live

Run these commands from `workers/resend-subscribe`. Install Wrangler locally or call it with `npx wrangler`. Do not print the API key into the shell history; `wrangler secret put` prompts for it.

0. The signup endpoint is `https://oklandlordhub-subscribe.oklandlordhub.workers.dev/api/subscribe`. The Cloudflare account subdomain is `oklandlordhub.workers.dev` and the Worker name is `oklandlordhub-subscribe`. `workers_dev` is true, and `wrangler.toml` has no route. Porkbun nameservers stay unchanged. `oklandlordhub.com` does not need to become a Cloudflare zone for this endpoint. The Worker is not deployed yet.

1. Resend domain verification is a future go-live note and needs John's approval. It is not part of this draft. When he approves it, add and verify the sending domain `oklandlordhub.com` in Resend, then copy the SPF, DKIM, and DMARC records from the Resend domain page into the existing Porkbun DNS. Do not change nameservers. The Worker does not send mail. Verification is what lets a later broadcast come from `oklandlordhub.com`.
2. In Resend, create a segment named `ok-landlord-hub` and copy its segment id.
3. Create a Resend API key that can manage contacts. Store it as a Worker secret:

   ```sh
   wrangler secret put RESEND_API_KEY
   ```

4. Open `wrangler.toml` and add a `[vars]` table. Set `RESEND_AUDIENCE_ID` to the segment id copied in step 2. `RESEND_SEGMENT_ID` may be used instead. If both are present, `RESEND_SEGMENT_ID` is the one that is sent.

5. A deploy is not part of this draft. The Worker is not deployed yet. When John approves a deploy, run it from this directory. `workers_dev` is true, so that publishes `https://oklandlordhub-subscribe.oklandlordhub.workers.dev` and does not change Porkbun nameservers.

   ```sh
   wrangler deploy
   ```

6. After that future deploy, confirm `https://oklandlordhub-subscribe.oklandlordhub.workers.dev/api/subscribe` answers. The form on `https://oklandlordhub.com/` already posts to that URL.
7. Submit one test address from the homepage. In Resend, confirm the contact exists, `unsubscribed` is false, and the contact is in `ok-landlord-hub`.

Local development uses `.dev.vars` for `RESEND_API_KEY`. That file is gitignored. `wrangler dev` serves the Worker on localhost. It does not deploy the Worker and does not change Porkbun nameservers.

## Sending a playbook note

Send from Resend when a new Oklahoma playbook publishes. Use a from-address on `oklandlordhub.com`, target the `ok-landlord-hub` segment, and include Resend’s one-click unsubscribe. There is no weekly or monthly schedule. The site copy is “when a new Oklahoma playbook publishes” because that is the real cadence.

Contacts are single opt-in: the form is the consent, and the privacy line names Resend, the purpose, and `5dogsproperties@gmail.com`.
