# BLUTEK contact delivery configuration

The public form posts to `/api/contact`, where the Pages Function validates the Cloudflare Turnstile token before forwarding a validated message to the dedicated mail Worker.

## Pages production secrets/variables
- `TURNSTILE_SECRET_KEY` — encrypted Turnstile secret.
- `MAILER_SHARED_SECRET` — encrypted shared secret; must exactly match the Worker secret.
- `CONTACT_WEBHOOK_URL` — HTTPS URL of the deployed `blutek-contact-mailer` Worker.

## Mail Worker
- `MAILER_SHARED_SECRET` — encrypted Worker secret matching the Pages secret.
- `CONTACT_DESTINATION` — encrypted Worker secret containing the verified destination mailbox. Keeping it server-side avoids publishing the mailbox in site or repository source.
- `EMAIL` — Cloudflare Email Sending binding configured in `wrangler.jsonc`.

Never commit secret values, `.env*`, `.dev.vars*`, or `.wrangler/` state.
