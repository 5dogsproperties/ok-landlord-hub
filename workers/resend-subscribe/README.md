# oklandlordhub-subscribe

Cloudflare Worker that accepts `POST /api/subscribe` from OK Landlord Hub and stores the address as a Resend contact. When a segment id is configured, the contact is added to the Resend segment named `ok-landlord-hub`.

The homepage form posts here with progressive enhancement. With JavaScript it sends JSON `{ email, company, source }`. Without JavaScript the browser submits the form fields and the Worker replies with an HTML confirmation.

This directory is source only. Nothing here is deployed by the draft pull request.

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

0. `oklandlordhub.com` must first become an active Cloudflare zone. The domain currently uses Porkbun nameservers, and `subscribe.oklandlordhub.com` does not resolve. Any Porkbun nameserver change needs John's approval. Before that change, copy and then preserve the existing GitHub Pages records (A, AAAA, and the www CNAME), the Google verification TXT record, MX, SPF, and `_acme-challenge` records, and any Resend DNS records. The form already posts to `https://subscribe.oklandlordhub.com/api/subscribe`, and `wrangler.toml` names that same hostname, but the custom domain cannot attach until this zone exists. Deploy the Worker and check `https://subscribe.oklandlordhub.com/api/subscribe` before `index.html` merges.

1. In Resend, add and verify the sending domain `oklandlordhub.com`. Copy the SPF, DKIM, and DMARC records from the Resend domain page into DNS for that domain. The Worker does not send mail. Verification is what lets a later broadcast come from `oklandlordhub.com`. Keep the records from Step 0 in place when those Resend records are added.
2. In Resend, create a segment named `ok-landlord-hub` and copy its segment id.
3. Create a Resend API key that can manage contacts. Store it as a Worker secret:

   ```sh
   wrangler secret put RESEND_API_KEY
   ```

4. Open `wrangler.toml` and add a `[vars]` table. Set `RESEND_AUDIENCE_ID` to the segment id copied in step 2. `RESEND_SEGMENT_ID` may be used instead. If both are present, `RESEND_SEGMENT_ID` is the one that is sent.

5. Deploy only after Step 0. `workers_dev` is false, so deploy does not publish a `workers.dev` hostname. `wrangler deploy` attaches `subscribe.oklandlordhub.com` only when `oklandlordhub.com` is already an active Cloudflare zone. It does not attach that hostname while DNS is still at Porkbun.

   ```sh
   wrangler deploy
   ```

6. Confirm the hostname answers `https://subscribe.oklandlordhub.com/api/subscribe`. The form on `https://oklandlordhub.com/` already posts to that URL.
7. Submit one test address from the homepage. In Resend, confirm the contact exists, `unsubscribed` is false, and the contact is in `ok-landlord-hub`.

Local development uses `.dev.vars` for `RESEND_API_KEY`. That file is gitignored. `wrangler dev` serves the Worker on localhost and does not replace the production route.

## Sending a playbook note

Send from Resend when a new Oklahoma playbook publishes. Use a from-address on `oklandlordhub.com`, target the `ok-landlord-hub` segment, and include Resend’s one-click unsubscribe. There is no weekly or monthly schedule. The site copy is “when a new Oklahoma playbook publishes” because that is the real cadence.

Contacts are single opt-in: the form is the consent, and the privacy line names Resend, the purpose, and `5dogsproperties@gmail.com`.
