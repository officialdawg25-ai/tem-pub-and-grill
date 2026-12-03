# TEM owner and staff portal — deployment and launch checklist

## Portals

- Public storefront: `/`
- Owner / manager portal: `/admin`
- Staff order operations: `/staff`

All three use the same TEM Supabase project. The public storefront listens for realtime changes to published menu, site content, section visibility, events, promotions, gallery and business settings. Both private portals listen for order changes.

## Access model

- **Owner:** full website, catalogue, media, events, promotions, settings, team and order authority.
- **Manager:** website copy/media, catalogue, events/promotions, and order operations. Cannot manage staff or owner-only business settings/section visibility.
- **Staff:** order queue and order status operations only.
- Each person must use an individual Supabase Auth account. Shared credentials are not supported.
- TOTP authenticator verification is required. The database staff helper and management Edge Functions require JWT assurance level `aal2`; the portal UI is not the only security boundary.
- Order transitions are validated server-side by `tem-order-status`; browser clients cannot directly update order rows.

## Required one-time project configuration

The TEM project currently has **zero Auth users, zero staff memberships, zero products and zero orders**. Online ordering, collection and delivery are all disabled. Do not invent catalogue records or turn checkout on until TEM confirms its real menu and operating details.

1. Configure Supabase Auth email delivery (SMTP) so owner/staff invitations and password setup emails can actually be delivered.
2. Add the following Auth redirect URLs to the Supabase Auth URL configuration:
   - `https://tem-pub-and-grill.pages.dev/**`
   - `https://*.tem-pub-and-grill-preview.pages.dev/**`
   - Add any verified custom domain when TEM owns and connects one.
3. In Supabase Edge Function Secrets, set:
   - `TEM_OWNER_BOOTSTRAP_TOKEN`: a one-time high-entropy secret (generate it privately, e.g. `openssl rand -hex 32`). Do not put it in source control or this document.
   - `TEM_ALLOWED_ORIGIN`: the exact approved public site origin if an additional origin is required. The function already allows the production Pages origin and preview subdomains.
   - `RESEND_API_KEY`: Resend API key for customer status emails.
   - `TEM_NOTIFICATION_FROM`: a verified sender identity/domain accepted by Resend.
4. Confirm the Supabase Edge Functions `tem-owner-bootstrap`, `tem-staff-admin`, and `tem-order-status` are active. The latter two require JWT verification and additionally check AAL2.
5. Open `/admin`, choose **Set up the first owner**, and use the privately configured one-time token. The first owner must accept the email invitation, set a password, sign in and enrol a TOTP authenticator. The bootstrap endpoint permits only one owner membership.
6. After owner setup, invite managers and staff from **Staff access**. Each invited person accepts their own invitation and enrols their authenticator.

## Business activation checklist

Do not enable customer checkout until all applicable items are confirmed by the business owner:

- Real product names, categories, descriptions, portion labels, prices and product photographs.
- Opening hours, physical address, telephone and WhatsApp contact.
- Collection process and/or delivery area, delivery fees and fulfilment capacity. Delivery fees are not currently modelled in the checkout flow; do not enable delivery until that pricing/rules requirement is implemented and agreed.
- PayFast merchant configuration, return URLs, ITN verification, payment reconciliation and a real low-value end-to-end sandbox test.
- Verified Resend sender and a delivered customer notification test.
- Staff devices, staff accounts, authenticator enrolment and a complete order-status rehearsal.

The current database has `orders_enabled=false`, `collection_enabled=false`, and `delivery_enabled=false`. Keep those switches off until the owner completes the checklist.

## Customer / staff / owner flow

1. Customer selects a published, available, non-demo product. Prices are recalculated from database records by the existing server-side order creation/checkout path.
2. After checkout is fully configured, the order is created and appears in the staff and owner order queues.
3. Staff advances the order through the permitted states: submitted → received/confirmed → preparing → ready → completed (or cancelled where allowed).
4. When the status becomes **ready**, the server attempts a customer email via Resend and records the result in `order_notification_log`. If no customer email exists or delivery fails, staff must use the displayed WhatsApp fallback and tell the owner; do not claim an email was sent.
5. The owner portal receives the same order changes through Supabase Realtime.

## Verification boundary

GitHub Actions typecheck and production build must pass, and the Cloudflare Pages preview deployment must succeed. A successful build is not the same as a live payment test, email delivery test, authenticated role test, or visual browser QA. Record those separately before launch.
