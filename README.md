# TEM — More than a Tavern

A premium digital business experience for TEM Pub & Grill, built by Noctra Hours.

## Stack
- React 19 + TypeScript + Vite
- Supabase Auth + PostgreSQL + Row Level Security
- Supabase Edge Function for server-side order creation
- Cloudflare Pages preview project connected to the feature branch

## Getting started
1. Copy `.env.example` to `.env.local`.
2. Add the TEM Supabase project URL and publishable/anon key.
3. Run `npm install` and `npm run dev`.

## Demo status
The storefront uses clearly labelled illustrative food photography, sample menu descriptions and example ZAR prices until the owner supplies verified content. The basket is interactive. The checkout flow is wired to the server-side `create-order` Edge Function, but the TEM business setting `orders_enabled` is currently false, so no customer order can be submitted yet. No payment provider is connected and no card details are collected.

## Database
The additive TEM schema and security refinements are applied to the dedicated TEM Supabase project. The migration filenames intentionally match the remote migration versions:
- `20261128075945_tem_core.sql`
- `20261128080028_tem_security_refinement.sql`
- `20261128080220_tem_order_table_privileges.sql`
- `20261128080347_tem_public_policy_split.sql`
- `20261128080534_tem_checkout_order_insert_fix.sql`

Public users can only read published catalogue/content. Private order records are not accessible to anonymous users. Order creation runs through a server-side function; browser clients cannot execute the order RPC directly. Staff access requires an invited Supabase Auth account and a provisioned `staff_members` role.

## Owner information required
- Verified address and map pin
- Phone, WhatsApp number, email and social links
- Opening hours
- Final bakery, kitchen and braai menu, descriptions, prices and availability
- Collection/delivery policy and service area
- Event/reservation policy
- Owner/staff email addresses and roles
- Approved TEM photography and brand assets
- Payment preference, if online payment is required

No service-role key belongs in the browser. Production deployments and DNS changes require owner approval.


## Bakery preview iteration
The bakery preview presents seven curated bakery items, including individual brown and white bread loaves, and a scroll-led flour transition between the opening hero and bakery department. Bakery prices not supplied by the owner remain unconfirmed in the demo catalogue.


## Search visibility (SEO)
Build-time SEO is handled by `scripts/seo/vite-plugin-tem-seo.mjs` (metadata, JSON-LD, static crawlable shell, `robots.txt`, `sitemap.xml`, `404.html`). Owner-published facts and menu are added at runtime by `src/lib/structuredData.ts`. Business facts used at build time live only in `scripts/seo/business.mjs`.

- Set `VITE_SITE_URL` in the Cloudflare Pages **Production** environment once the business domain is connected. Without it, no canonical URL or sitemap is emitted (correct for previews).
- `*.pages.dev`, `/admin`, `/staff`, `/manage`, `/set-password` and `/auth/*` send `X-Robots-Tag: noindex` (`public/_headers`).
- `npm run seo:check` validates a build; CI runs it for preview and production modes.
- Google Analytics 4 loads only when `VITE_GA_MEASUREMENT_ID` is set and the visitor accepts analytics cookies.
- Full audit, owner actions and Google/Bing setup steps: `docs/SEO-SEARCH-VISIBILITY-HANDOVER.md`.
