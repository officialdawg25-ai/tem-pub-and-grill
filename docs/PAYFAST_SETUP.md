# TEM PayFast setup

TEM uses PayFast hosted checkout. Card details are entered on PayFast, never on TEM.
Everything secret lives in Supabase Edge Function secrets; nothing goes into Vite variables, GitHub or the browser.

## 1. Find the live website address

The site is deployed by Cloudflare (Workers project **tem-pub-and-grill**, built from `main`).
In Cloudflare: **Workers & Pages → tem-pub-and-grill → Settings → Domains & Routes** (or the **Visit** button).
It looks like `https://tem-pub-and-grill.<your-account-subdomain>.workers.dev`, or your custom domain once one is attached.
Below, `<LIVE>` means that origin with no trailing slash.

The Edge Functions already accept, without any setting: any `tem-pub-and-grill.<subdomain>.workers.dev` host (and its version previews),
`tem-pub-and-grill.pages.dev`, the `tem-pub-and-grill-preview.pages.dev` previews, and `tempubandgrill.co.za` / `www.tempubandgrill.co.za`.
Any other address must be added to `TEM_ALLOWED_ORIGINS`.

## 2. Supabase Auth URLs (replaces `http://localhost:3000`)

**Authentication → URL Configuration**

| Field | Value |
| --- | --- |
| Site URL | `<LIVE>` |
| Redirect URLs | `<LIVE>/set-password`, `<LIVE>/**`, `https://feature-bakery-cinematic-dep.tem-pub-and-grill-preview.pages.dev/**` |

Staff invites and password resets redirect to `/set-password?portal=…` on the address the owner was using, so that address must be in this list.
PayFast's return/cancel URLs do **not** go here: they are built by the `payfast-checkout` function from the shopper's own (allow-listed) address.

## 3. Edge Function secrets

**Project Settings → Edge Functions → Secrets**

| Secret | Value |
| --- | --- |
| `PAYFAST_MERCHANT_ID` | Merchant ID from PayFast (Settings → Developer settings) |
| `PAYFAST_MERCHANT_KEY` | Merchant key from PayFast |
| `PAYFAST_PASSPHRASE` | The *Salt passphrase* set in PayFast developer settings. It must match exactly, or every signature fails. Leave unset only if PayFast has none. |
| `PAYFAST_MODE` | `sandbox` for testing, `live` for real payments |
| `TEM_ALLOWED_ORIGINS` | Optional, comma-separated extra HTTPS origins, e.g. a custom domain not listed above |
| `PAYFAST_NOTIFY_URL` | Optional. Defaults to `<SUPABASE_URL>/functions/v1/payfast-itn`; only set it if you proxy the ITN elsewhere |

`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are provided by the platform.

PayFast sandbox test merchant (public test values from PayFast's docs): merchant ID `10000100`, key `46f0cd694581a`; set the passphrase to whatever you configure on your own sandbox account (sandbox.payfast.co.za).

## 4. Deploy the database and functions

```bash
supabase link --project-ref <your-project-ref>
supabase db push                       # includes 20261206120000_tem_order_lifecycle.sql
supabase functions deploy payfast-checkout payfast-itn payfast-status tem-order-status tem-staff-admin tem-owner-bootstrap
```

`supabase/config.toml` keeps `verify_jwt = false` on `payfast-checkout`, `payfast-itn` and `payfast-status`; PayFast cannot send a Supabase JWT to the ITN.
The functions share code in `supabase/functions/_shared/`; the CLI bundles it automatically.

## 5. Turn ordering on

Owner portal → **Settings** → tick **Online ordering**, choose collection/delivery, save. Until then checkout returns "Online ordering is not enabled yet".

## Payment flow

1. `payfast-checkout` creates the order with database prices (`create_tem_order`), a pending `order_payments` row and the signed hosted-checkout fields.
2. The browser posts those fields to PayFast (`sandbox.payfast.co.za` or `www.payfast.co.za` by `PAYFAST_MODE`).
3. PayFast calls `payfast-itn`, which checks, in order: merchant ID, source (live mode: PayFast's published ranges or the current DNS of its notify hosts), signature (all posted fields in order, PHP `urlencode`), PayFast's `/eng/query/validate`, and the amount. Only then is the order marked **paid**. `FAILED` and `CANCELLED` are recorded as such.
4. The customer returns to `<LIVE>/?payment=return&ref=…`; the page asks `payfast-status`. A browser return alone never marks an order paid.

## Before accepting real payments

- Complete a sandbox payment with a real, owner-approved catalogue item.
- Check the order shows **Paid** on the portal order board and the collection code works at the Collect desk.
- Cancel one sandbox payment and confirm it is not marked paid.
- Confirm TEM's final menu, prices, collection/delivery rules and public domain.
- Then set `PAYFAST_MODE=live` and replace the sandbox merchant ID, key and passphrase with the live ones.

If an ITN fails, **Edge Functions → payfast-itn → Logs** shows the reason returned (`Signature mismatch`, `Untrusted source`, `Amount mismatch`, …).
