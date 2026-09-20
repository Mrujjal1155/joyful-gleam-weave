# Cloudflare Self-Hosting Guide for lovableCredit.com

This project is a TanStack Start full-stack React app. The build already targets the `cloudflare-module` Nitro preset, which produces a Cloudflare Worker entry at `dist/server/index.mjs` and static client assets under `dist/client`. The Worker uses the `env.ASSETS` binding to serve those static files.

This guide assumes you have the source code on GitHub and want to deploy to **your own** Cloudflare account.

---

## 1. Prerequisites

- A Cloudflare account (free plan works).
- The source code cloned locally.
- [Node.js](https://nodejs.org/) or [Bun](https://bun.sh/) installed.
- Your **Supabase** project still running (this app uses Supabase for database, auth and storage).

---

## 2. Install dependencies

```bash
bun install
# or: npm install
```

---

## 3. Configure environment variables

Copy the example file and fill in your real values:

```bash
cp .env.example .env
```

At minimum you need:

| Variable | Why you need it |
|----------|-----------------|
| `SUPABASE_URL` / `VITE_SUPABASE_URL` | Your Supabase project URL. |
| `SUPABASE_PUBLISHABLE_KEY` / `VITE_SUPABASE_PUBLISHABLE_KEY` | Supabase anon key (safe to expose to browser). |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service-role key (server-only). |
| `SITE_URL` / `VITE_SITE_URL` / `PRODUCTION_SITE_URL` | The public domain you will host on, e.g. `https://lovablecredit.com`. |

Optional but recommended if you use those features:

- `QORIX_KEY` — product/reseller API
- `EPS_USERNAME`, `EPS_PASSWORD`, `EPS_HASH_KEY`, `EPS_MERCHANT_ID`, `EPS_STORE_ID`, `EPS_SECRET_KEY` — EPS Bangladesh gateway
- `BINANCE_API_KEY`, `BINANCE_API_SECRET`, `BINANCE_PAY_ID` — Binance Pay
- `USDT_BEP20_ADDRESS`, `USDT_TRC20_ADDRESS` — crypto wallet addresses shown to customers
- `RESEND_API_KEY`, `RESEND_FROM` — email notifications
- `LOVABLE_CRON_SECRET` — protects the EPS forwarding retry cron endpoint

> **Security:** never commit `.env` or `.dev.vars` to Git. They are already in `.gitignore`.

---

## 4. Install Wrangler and authenticate

```bash
bun add -d wrangler
# or: npm install -D wrangler

npx wrangler login
```

---

## 5. Configure Wrangler

Open `wrangler.toml`. Change:

```toml
name = "lovablecredit"
```

to whatever Worker name you want.

If you already have a domain, uncomment and set the `[vars]` section:

```toml
[vars]
SITE_URL = "https://lovablecredit.com"
VITE_SITE_URL = "https://lovablecredit.com"
PRODUCTION_SITE_URL = "https://lovablecredit.com"
```

> `VITE_` prefixed variables are inlined into the client bundle at build time, so they must be present when you run `bun run build`.

---

## 6. Upload secrets to Cloudflare

Secrets are never written in `wrangler.toml`. Upload each one:

```bash
wrangler secret put SUPABASE_URL
wrangler secret put SUPABASE_PUBLISHABLE_KEY
wrangler secret put SUPABASE_SERVICE_ROLE_KEY
wrangler secret put QORIX_KEY
wrangler secret put BINANCE_API_KEY
wrangler secret put BINANCE_API_SECRET
wrangler secret put BINANCE_PAY_ID
wrangler secret put USDT_BEP20_ADDRESS
wrangler secret put USDT_TRC20_ADDRESS
wrangler secret put EPS_USERNAME
wrangler secret put EPS_PASSWORD
wrangler secret put EPS_HASH_KEY
wrangler secret put EPS_MERCHANT_ID
wrangler secret put EPS_STORE_ID
wrangler secret put EPS_SECRET_KEY
wrangler secret put RESEND_API_KEY
wrangler secret put RESEND_FROM
wrangler secret put SUPPORT_CONTACT
wrangler secret put LOVABLE_CRON_SECRET
```

You will be prompted to paste the value for each.

---

## 7. Build and deploy

```bash
bun run deploy:cloudflare
# which runs: bun run build && wrangler deploy
```

After it finishes, Wrangler prints the deployed Worker URL, for example:

```
https://lovablecredit.your-account.workers.dev
```

---

## 8. Connect your custom domain

1. In the Cloudflare dashboard, go to **Workers & Pages** → select your worker → **Triggers** → **Custom Domains**.
2. Click **Add Custom Domain** and enter your domain (e.g. `lovablecredit.com`).
3. Also add `www.lovablecredit.com` if you want it to work.
4. Make sure the DNS records point to Cloudflare (orange-clouded / proxied).

After the domain is active, update `wrangler.toml`:

```toml
[vars]
SITE_URL = "https://lovablecredit.com"
VITE_SITE_URL = "https://lovablecredit.com"
PRODUCTION_SITE_URL = "https://lovablecredit.com"
```

Then redeploy:

```bash
bun run deploy:cloudflare
```

---

## 9. Important post-deploy checklist

### 9.1 Supabase Auth redirect URLs

Go to your Supabase project → **Authentication** → **URL Configuration** and add your Cloudflare domain(s) to the redirect allow-list, e.g.:

```
https://lovablecredit.com
https://lovablecredit.com/auth/callback
https://www.lovablecredit.com
```

### 9.2 EPS IPN URL

If you use EPS Bangladesh, log in to the EPS merchant panel and set the IPN URL to:

```
https://lovablecredit.com/api/IPNReceive
```

(Replace `lovablecredit.com` with your real domain.)

### 9.3 Email DNS records

If you use Resend, verify your sending domain in Resend and add the required DNS records (SPF, DKIM, DMARC) in Cloudflare.

### 9.4 Binance / crypto callback URLs

Update any external payment/webhook dashboards to point at your new domain.

---

## 10. Local preview with Wrangler

You can test the production build locally before deploying:

```bash
cp .dev.vars.example .dev.vars
# edit .dev.vars with your real secrets
bun run preview:cloudflare
# which runs: bun run build && wrangler dev
```

Then open the local URL Wrangler prints (usually `http://localhost:8788`).

---

## 11. GitHub → Cloudflare CI/CD (optional)

You can automate deploys with Cloudflare Pages/Workers Git integration:

1. In Cloudflare dashboard, go to **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
2. Select your GitHub repository.
3. Build settings:
   - **Build command:** `bun run build`
   - **Build output directory:** `dist/client`
   - However, because this is an SSR Worker, you may prefer using **Wrangler Action** (see below).

### Recommended: GitHub Actions with Wrangler

Create `.github/workflows/deploy.yml`:

```yaml
name: Deploy to Cloudflare
on:
  push:
    branches: [main]
jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: oven-sh/setup-bun@v1
        with:
          bun-version: latest
      - run: bun install
      - run: bun run build
      - uses: cloudflare/wrangler-action@v3
        with:
          apiToken: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          command: deploy
```

Set `CLOUDFLARE_API_TOKEN` in your GitHub repository secrets. The token needs **Cloudflare Workers Edit** and **Account** permissions.

---

## 12. Troubleshooting

### `nodejs_compat` errors

The app uses Node.js built-ins like `crypto` and `Buffer`. `wrangler.toml` already includes:

```toml
compatibility_flags = ["nodejs_compat"]
```

### Missing env var at runtime

If a server function throws about a missing env var, you probably forgot `wrangler secret put <NAME>` or did not set a `[vars]` value in `wrangler.toml`.

### `VITE_` variables not working on the client

`VITE_*` variables are baked into the client bundle during `bun run build`. They must be present in the environment at build time, not just at runtime.

### EPS forwarding not receiving IPNs

Make sure the EPS merchant panel IPN URL is exactly:

```
https://your-domain.com/api/IPNReceive
```

And that `EPS_SECRET_KEY` matches the EPS panel secret key.

---

## 13. What is deployed?

- **SSR / API / server functions** → Cloudflare Worker (`dist/server/index.mjs`)
- **Static assets** (JS, CSS, images) → Cloudflare Worker static assets binding (`dist/client`)
- **Database / auth / storage** → stays on your Supabase project
- **EPS, Binance, Resend** → configured via Cloudflare secrets and your existing dashboards

You remain in full control of your domain, hosting and secrets. Lovable only continues to be the build/dev environment; the live site runs on your Cloudflare account.
