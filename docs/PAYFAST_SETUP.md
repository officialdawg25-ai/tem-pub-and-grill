# TEM PayFast setup

TEM uses PayFast hosted checkout. Card details are entered on PayFast, never on TEM.

## Edge Function secrets

In the TEM Supabase project, open **Project Settings → Edge Functions → Secrets** and add these values. Do not put merchant secrets in Vite variables, GitHub source, or the browser.

| Secret | Value |
| --- | --- |
| `PAYFAST_MERCHANT_ID` | Merchant ID from the PayFast merchant account |
| `PAYFAST_MERCHANT_KEY` | Merchant key from the PayFast merchant account |
| `PAYFAST_PASSPHRASE` | The passphrase configured in PayFast |
| `PAYFAST_MODE` | `sandbox` for testing; change to `live` only after sandbox sign-off |
| `TEM_ALLOWED_ORIGIN` | Optional exact HTTPS origin for a custom TEM domain; preview Pages hosts are already allow-listed |

The Supabase Edge Functions already receive `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` from the platform.

## Payment flow

1. The server creates the order using the database catalogue and current database prices.
2. The server creates a pending PayFast payment record and signs the hosted-checkout fields.
3. The customer is redirected to PayFast.
4. PayFast sends an ITN to `/functions/v1/payfast-itn`.
5. The ITN handler checks the signature, live-mode source IP, merchant, amount and PayFast server validation response before changing payment state to paid.
6. The return page reads payment status from the server. A browser return alone never marks an order paid.

## Before accepting real payments

- Complete a sandbox payment from a real, owner-approved TEM catalogue item.
- Confirm the ITN is received and the owner order workspace shows **PAYMENT: PAID**.
- Confirm failed/cancelled payments are not marked paid.
- Confirm TEM's final menu, prices, collection/delivery rules and public domain.
- Only then switch `PAYFAST_MODE` to `live` and replace sandbox credentials with the merchant's live credentials.

The current preview catalogue remains illustrative until TEM confirms its real menu. Ordering remains disabled by the existing business settings until the owner enables it.
