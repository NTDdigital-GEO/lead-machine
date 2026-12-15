# Lead Machine

NTD Digital's Lead Machine site: a visitor enters their website, AI reads it and designs a free
lead magnet, and follow-up pages sell the landing page, emails and launch packages.

The pages and the backend are one Cloudflare Worker. Pages are static files in `public/`; the
Worker in `src/` handles `/api/*`.

## Pages

| Path | What it is |
|---|---|
| `/` | Landing page: enter a website, see the lead magnet cover, leave an email |
| `/m/?id=…` | Online version of a generated lead magnet (prints to PDF) |
| `/services/?lead=…&add=B1` | Services and self-checkout; `lead` and `add` come from emails |
| `/apply/` | Managed-ads application, routed by the answers |

## Run it locally

```bash
npm install
cp .dev.vars.example .dev.vars
npm run dev
```

Open http://localhost:8787. Without `ANTHROPIC_API_KEY` in `.dev.vars` the generator runs in
**demo mode**: it still reads the website (text, logo, colours) but chooses the lead magnet from
built-in rules, so results are generic. Add the key to see real output.

```bash
npm test
```

## Deploy

Live at https://lead-machine.ntd-digital-geo.workers.dev (Cloudflare account "NTD Digital GEO";
the account and the `lead-machine` D1 database are already set in `wrangler.jsonc`).

1. `npx wrangler login`
2. Create the queue that writes the full lead magnets, once per account:
   `npx wrangler queues create lead-machine-write`. Deploying fails if it does not exist.
   Tables are created automatically on first use. For a fresh copy in another account, also create a
   database with `npx wrangler d1 create lead-machine` and put its id and the account id in `wrangler.jsonc`.
3. Set the secrets you have (each is optional; the feature stays off without it):

   | Secret | Turns on |
   |---|---|
   | `ANTHROPIC_API_KEY` | AI generation (otherwise demo mode) |
   | `IP_SALT` | Any random string; used to hash visitor IPs for rate limits |
   | `TURNSTILE_SECRET` + `TURNSTILE_SITE_KEY` (var) | Bot check on the website form |
   | `BREVO_API_KEY` + `BREVO_SENDER_EMAIL`, `BREVO_LIST_ID` (vars) | Contact sync and the delivery email. Create the contact attributes `COMPANY`, `LM_ID`, `LM_TITLE`, `LM_DOMAIN`, `LM_STAGE`, `LM_OFFERS` and `LM_APPLICATION` in Brevo first; if any is missing, contacts are saved with the name and email only |
   | `STRIPE_SECRET_KEY` | Checkout on the services page |
   | `STRIPE_WEBHOOK_SECRET` | Marking orders paid; point a Stripe webhook for `checkout.session.completed` at `/api/stripe/webhook` |

   ```bash
   npx wrangler secret put ANTHROPIC_API_KEY
   ```
4. `npm run deploy`

## Static demo on GitHub Pages

GitHub Pages serves files only, so it cannot run the Worker. `npm run build:pages` writes a
demo of the same pages to `dist-pages/lead-machine/`, with the `/api/*` calls answered in the
browser by `static-demo/api.js`. The demo shows the design and the flow with sample results: it
does not read websites, send email or take payments, and every page carries a notice saying so.

To publish it, copy the contents of `dist-pages/lead-machine/` to the root of the `gh-pages`
branch. To look at it first, serve `dist-pages/` and open `/lead-machine/`.

## Where things are

- `src/catalog.js`: products and prices (draft values). Change prices here only.
- `src/ai.js`: the prompts and JSON formats for the lead magnet design and the full version.
- `src/site.js`: reading a website: text, logo and brand colours.
- `src/fallback.js`: rule-based generator used in demo mode and when the AI call fails.
- `src/shape.js`: format labels and clean-up of generated output, shared with the static demo.
- `static-demo/`: the build script and in-browser stand-in for the GitHub Pages demo.
- `wrangler.jsonc`: models, daily limits and other settings.

## Abuse and cost guards

Per-IP daily limit, total daily limit, 30-day reuse of results for the same domain, optional
Turnstile, and only public http(s) addresses are read. Website text is not stored; only the
generated result is.

## Not built yet

- PDF file of the lead magnet (the online version prints to PDF for now)
- The follow-up email sequences in Brevo (only the delivery email is sent from here)
- Work orders after payment, intake form, and marking a Lead Machine as delivered
- Booking tool for strategy calls (`BOOKING_URL` is a plain link for now)
- Meta Pixel / GA4 events (events are logged to the `events` table)
- Maintenance subscription checkout
