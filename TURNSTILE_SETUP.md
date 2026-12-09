# Turnstile contact form deployment

1. In Cloudflare Turnstile, create a widget for `bluteksolutions.com`.
2. Replace `YOUR_TURNSTILE_SITE_KEY` in `index.html` with the widget sitekey. The sitekey is public.
3. In the Cloudflare Pages project, add `TURNSTILE_SECRET_KEY` as an encrypted secret. Never place it in HTML or commit it.
4. Configure `CONTACT_WEBHOOK_URL` as an encrypted secret. It must be a server-side mail/automation endpoint that delivers submissions to the private business inbox. Do not expose the inbox address in the page source.
5. Deploy. `functions/api/contact.js` processes POST requests at `/api/contact`, validates the Turnstile token server-side, rejects invalid submissions, and then calls the private delivery endpoint.
