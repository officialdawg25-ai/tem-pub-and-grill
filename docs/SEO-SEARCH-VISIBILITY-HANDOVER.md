# TEM Pub & Grill: Search visibility, local SEO and indexing handover

Prepared by Noctra Hours · Audit and implementation date: 6 December 2026
Branch: `ccr-fde2d181-235uen` (built on `feature/bakery-cinematic-department`)

This document records what was audited, what was implemented and tested, and every action that only the owner can take. Nothing here claims that Google has verified, crawled or indexed the site: **no production domain exists yet**, so none of that has happened.

---

## 1. Audit: actual project state

| Area | Status | Finding |
|---|---|---|
| Repository | VERIFIED | `officialdawg25-ai/tem-pub-and-grill`. Default branch `main` contains **only a README and one migration**; the application lives on `feature/bakery-cinematic-department` (324 commits). |
| Rendering | VERIFIED | React 19 + Vite 7 single-page app, client-side rendered. All business content comes from Supabase at runtime. No router: the public site is one URL (`/`); `/admin`, `/staff`, `/manage`, `/set-password` and `/auth/callback` render the private portal. |
| Hosting | VERIFIED | Cloudflare Pages project `tem-pub-and-grill-preview` (branch previews such as `feature-bakery-cinematic-dep.tem-pub-and-grill-preview.pages.dev`). A separate Cloudflare **Workers Builds** project `tem-pub-and-grill` **fails on every branch**, including `main`. |
| Production domain | **BLOCKED** | No business domain is registered or connected. `tem-pub-and-grill.pages.dev` (referenced in the edge functions) does not resolve. Preview URLs were **not** treated as the canonical domain. |
| DNS | BLOCKED | No domain, so there is nothing to inspect. No Cloudflare dashboard access was available. |
| Search Console / Bing / GBP / GA4 / GTM | VERIFIED absent | No verification tags, analytics, tag manager or Business Profile link in the code or live bundle. No Google account access was available to this engagement. |
| Indexing (before) | VERIFIED | Cloudflare adds `x-robots-tag: noindex` to preview deployments (correct). `robots.txt`, `sitemap.xml` and every unknown URL returned the app's HTML with **HTTP 200** (soft 404s; invalid robots.txt). |
| Metadata (before) | VERIFIED | Generic title "TEM — More than a Tavern", no canonical, no Open Graph, no favicon, no structured data. Hero H1 "Made over fire." did not name the business. |
| Business facts | VERIFIED | `business_settings`: name **TEM Pub & Grill**, tagline **More than a Tavern.**; phone, WhatsApp, email, address and opening hours are **all empty**; ordering, collection and delivery are **disabled**. 10 owner-published products with prices (5 kitchen/grill, 5 bakery). No events, promotions or gallery items. |
| Performance (before) | VERIFIED | ~17 MB page weight: an owner-uploaded hero video of **10.8 MB** (with a visible *CapCut* watermark), ~1.8 MB of stock Unsplash images, and 92 scroll-sequence frames requested at *high* priority during first paint. An unused Google Fonts stylesheet blocked rendering (the site renders in Arial). A 565 KB JavaScript bundle included the private portal for every visitor. |
| Missing assets | VERIFIED | `/assets/tem-chips.mp4` (hero chips film) was never committed; `/assets/coca-cola-can.png` is referenced in CSS but absent. |
| Security headers (before) | PARTIAL | `nosniff` and a referrer policy were present (Cloudflare defaults); no CSP, framing protection or permissions policy. Hashed and unhashed files shared a one-year `immutable` cache rule. |
| Secrets in bundle | VERIFIED clean | Only the Supabase publishable (anon) key is public, as designed. No service-role, PayFast merchant key or passphrase found. |
| Pre-existing UX bug | VERIFIED, fixed | On mobile and desktop the basket's close button was covered by the header (z-index), so the basket could not be closed with its X. |

---

## 2. Implemented and verified (in this branch)

All of the following was built, served through Cloudflare's own Pages emulator (`wrangler pages dev`, which applies `_headers`, `_redirects` and 404 handling) and tested in Chromium on mobile (Pixel 7) and desktop.

### Domain identity and crawler control
- **Canonical domain is configuration, not code.** `VITE_SITE_URL` (Cloudflare Pages *Production* environment variable) drives canonical tags, `og:url`, JSON-LD URLs, `robots.txt` Sitemap line and `sitemap.xml`. A `*.pages.dev`/`*.workers.dev`/localhost value is rejected.
- **No preview can compete with production:** every `*.pages.dev` host sends `X-Robots-Tag: noindex, nofollow` (`public/_headers`).
- **Real 404s:** a branded, `noindex` `404.html` means unknown URLs now return HTTP 404 instead of a soft 404.
- **Portal routes keep working:** `_redirects` rewrites `/admin`, `/staff`, `/manage`, `/set-password`, `/auth/*` (with and without trailing slashes) to the app with HTTP 200. *(A first attempt targeting `/index.html` produced a 308 redirect to `/`, which would have broken the portal; it was caught in testing and fixed.)*
- **Private routes are never indexed:** `X-Robots-Tag: noindex, nofollow` and `Cache-Control: no-store` on all portal/auth routes, plus a runtime `noindex` meta and removal of the canonical when the portal renders. The footer "Owner access" link is `rel="nofollow"`. These routes are intentionally *not* disallowed in robots.txt, so search engines can read the noindex directive (authentication remains the real protection).
- **robots.txt:** allows all public content, declares the sitemap on production builds, has no site-wide disallow.
- **sitemap.xml:** emitted only for a production domain; absolute canonical URL, image entry, and `lastmod` from the **git commit date of the last change to public-site source** (not the build time).

### On-page SEO
- Title: **"TEM Pub & Grill | Grill, Bakery & Pub in Mapale Village, Mopani"** (63 characters).
- Meta description (155 characters) built only from owner-published content.
- Robots meta, canonical, Open Graph and Twitter cards, `og:locale en_ZA`, `lang="en-ZA"`.
- One H1 on every render: the visual "Made over fire." now carries the business name for crawlers and screen readers ("TEM Pub & Grill, Mapale Village: Made over fire."), with no visual change.
- **Crawlable static shell:** the HTML now contains a semantic summary (H1, location, the four departments with links) mirroring the app's own copy; React replaces it on mount. Non-JavaScript crawlers and link previewers no longer see an empty page.
- Favicon (ICO + SVG), Apple touch icon, web manifest, 512 px logo and a 1200×630 social card, all derived from the existing "TEM." wordmark (no invented logo; replace when an official logo exists: `npm run brand:assets`).

### Structured data (JSON-LD)
- **Static (build time):** `WebSite`, `WebPage` and `Restaurant` + `BarOrPub` entity with name, slogan, description, locality (Mapale Village, Limpopo, ZA), area served (Mopani, Limpopo), and, on production builds, URL, logo and image. Stable `@id`s (`/#website`, `/#webpage`, `/#business`, `/#menu`).
- **Runtime (owner data):** merges into the same `@id`: telephone, email, street address, opening hours and official social profiles **only when the owner has entered them**, plus a `Menu` with `MenuSection`s and `MenuItem`s (price in ZAR) for **non-demo products with a confirmed price**. Verified live: 10 items in "Kitchen & Grill" (5) and "The Bakery" (5).
- **Never emitted:** ratings, reviews, `aggregateRating`, invented hours, coordinates or prices. CI fails if rating/review markup ever appears.

### Performance
- Removed the unused render-blocking Google Fonts stylesheet (zero visual change; the site uses Arial).
- The owner/staff portal is code-split (−67 KB from the public bundle).
- Scroll-sequence frames now start loading after the page `load` event (with a 4 s ceiling) at low priority; both sequences were verified to reach "ready" on mobile and desktop.
- Cache policy: content-hashed bundles moved to `/static/` (immutable, 1 year); unhashed `/assets/` media now cache for 1 day with revalidation (previously a stale replaced frame could persist for a year); the HTML uses `no-cache` (always revalidated) instead of `no-store`, so the back/forward cache works.

### Security headers
Content-Security-Policy (Supabase, PayFast form posts, Google Maps embed, GA4 allowed; framing denied), `X-Frame-Options: DENY`, `Permissions-Policy`, `Referrer-Policy`, `nosniff`, HSTS. **Zero CSP violations** across the public site, basket and portal in testing.

### Analytics (ready, inactive)
GA4 loads **only** if `VITE_GA_MEASUREMENT_ID` is set **and** the visitor accepts the POPIA-aligned consent banner (advertising storage always denied; "Cookie preferences" in the footer lets visitors change their mind). Events: `page_view` (once), `view_menu` (once per section), `add_to_cart` (real priced products only), `begin_checkout` and `order_submission` (real checkout only, not the demo checkout), `purchase` (only after PayFast payment is confirmed server-side, de-duplicated per order number), `phone_click`, `whatsapp_click`, `contact_click` (email) and `directions_click`. **Currently nothing loads, because no measurement ID exists.**

### Automation
- CI (`.github/workflows/ci.yml`) runs `scripts/seo/validate-seo.mjs` on a preview build *and* a production-mode build. It checks title/description length and uniqueness, a single H1, canonical correctness, the absence of preview URLs, robots/sitemap validity, JSON-LD validity, no rating markup, a noindex 404 page, portal noindex headers, portal rewrites, security headers, and no server secrets in bundles.
- Weekly monitor (`.github/workflows/seo-monitor.yml` + `scripts/seo/monitor-production.sh`): homepage 200, canonical, no accidental noindex, HTTP→HTTPS, robots/sitemap, real 404s, `/admin` noindex and TLS expiry (>21 days). It stays inactive until the repository variable `SITE_URL` is set, and (like all scheduled workflows) runs only from the default branch.

### Lighthouse (lab, local Pages emulator, median of 2 runs, same data and machine)

| | Perf | SEO | A11y | Best practices | FCP | LCP | CLS |
|---|---|---|---|---|---|---|---|
| Mobile, before | 83 | 92 | 87 | 96 | 2.14 s | 2.31 s | 0 |
| Mobile, after | 83 | **100** | 87 | 93* | **1.84 s** | **2.06 s** | 0 |
| Desktop, before | 84 | 92 | 91 | 100 | 0.52 s | 2.56 s | 0 |
| Desktop, after | **87** | **100** | 91 | 96* | **0.43 s** | **2.15 s** | 0 |

\*Best Practices dropped only because the missing `/assets/tem-chips.mp4` now correctly returns **404** (it previously returned the HTML page with a fake 200). Uploading the video, or removing the reference, restores the score. Mobile Total Blocking Time varied between runs (long frame-decoding tasks about 9 s into load in both builds), so it is reported as unchanged within noise. Page weight is still ~17 MB because of the owner's 10.8 MB hero video (see owner actions). **Lab results are not field data;** real Core Web Vitals will only exist in Search Console and CrUX after launch and sufficient traffic.

---

## 3. Implemented but not yet verified by Google
Everything in section 2 is deployable now, but **Google cannot crawl, verify or index anything** until a production domain exists. There is no Search Console property, sitemap submission, URL inspection, indexing status or Rich Results test result to report. The JSON-LD was validated structurally in CI and in the browser; run Google's Rich Results Test and the Schema.org Validator against the production URL after launch. Valid schema does not guarantee a rich result.

---

## 4. Owner actions required (in order)

### 4.1 Confirm and register the business domain *(blocks everything below)*
1. Choose the domain (for example a `.co.za` name). Register it through any ZACR-accredited registrar, or through Cloudflare Registrar if it supports the chosen extension.
2. Decide the canonical form. Recommended: the apex (`https://<domain>/`), with `www` redirecting to it.

### 4.2 Make one Cloudflare project the production site
> **Update, 6 December 2026:** at the owner's request this work was merged into `main`. `wrangler.jsonc` now gives the Workers Builds project `tem-pub-and-grill` a valid static-assets configuration (build `npm run build`, assets `dist/`, real 404s, `_headers`/`_redirects` honoured), and `.env.production` provides the public Supabase URL and publishable key as build defaults. The `*.workers.dev` and `*.pages.dev` hosts are always `noindex`. Attaching the business domain to the **Worker** (Worker → Settings → Domains & Routes → Add custom domain) is now the simplest path to production; the Pages steps below remain valid if you prefer Pages.

1. **Merge the work into `main`.** `main` currently contains no website. Merge `feature/bakery-cinematic-department` and then this branch (Noctra Hours can open the pull request on request).
2. In Cloudflare → Workers & Pages → `tem-pub-and-grill-preview` → Settings → Builds: set the **production branch to `main`**. Either delete or fix the failing *Workers Builds* project `tem-pub-and-grill`, so two projects do not deploy the same site.
3. Custom domains → add `<domain>` and `www.<domain>` (Cloudflare creates the DNS records when the zone is on Cloudflare).
4. SSL/TLS → Edge certificates: turn on **Always Use HTTPS**.
5. Rules → Redirect Rules → Single redirect: when *Hostname equals* `www.<domain>`, redirect dynamically to `concat("https://<domain>", http.request.uri.path)`, status **301**, preserve query string.
6. Settings → Environment variables → **Production only**: `VITE_SITE_URL=https://<domain>` (plus the IDs in 4.4–4.6 when you have them). Do not set `VITE_SITE_URL` for Preview. Redeploy.

### 4.3 Point the back end at the new domain (Supabase)
1. Edge Functions → Secrets: set `TEM_ALLOWED_ORIGIN=https://<domain>`. The functions otherwise only accept the preview hosts and the non-existent `tem-pub-and-grill.pages.dev`, so **payments, invites and order status updates would fail on the real domain**.
2. Authentication → URL configuration: set Site URL to `https://<domain>` and add `https://<domain>/set-password` and `https://<domain>/auth/callback` to the redirect URLs.

### 4.4 Google Search Console
1. Sign in at search.google.com/search-console with the business-owned Google account.
2. Add property → **Domain** → enter `<domain>`. Google shows a TXT value such as `google-site-verification=…`.
3. Cloudflare → DNS → Add record: Type **TXT**, Name **@**, Content the exact value Google shows, TTL Auto. Then click **Verify** in Search Console (DNS can take minutes to hours).
   *Fallback:* use a URL-prefix property with the HTML tag method, and put only the token in `VITE_GOOGLE_SITE_VERIFICATION`.
4. Sitemaps → submit `https://<domain>/sitemap.xml`.
5. URL Inspection → `https://<domain>/` → *Test live URL* → *Request indexing* (once only).
6. Settings → Users and permissions: add Noctra Hours as a *Full* (not Owner) user, if you want ongoing monitoring.
7. After 2–4 weeks, review Pages (indexing), the Google-selected canonical, Core Web Vitals and Performance (queries). Set the GitHub repository variable `SITE_URL` to activate the weekly monitor.

### 4.5 Bing Webmaster Tools
At bing.com/webmasters, choose **Import from Google Search Console**: it verifies and imports the sitemap in one step. If you want IndexNow, generate a key, set `INDEXNOW_KEY` in Cloudflare Production and redeploy. Submit URLs only when content actually changes.

### 4.6 Google Analytics 4 (optional)
1. analytics.google.com → Admin → Create property "TEM Pub & Grill" (time zone South Africa, currency ZAR) → Web data stream for `https://<domain>`.
2. Copy the `G-…` Measurement ID into `VITE_GA_MEASUREMENT_ID` (Cloudflare Production) and redeploy. The consent banner appears automatically.
3. In GA4, mark `order_submission`, `purchase`, `phone_click`, `whatsapp_click` and `directions_click` as key events. Link GA4 to Search Console (Admin → Product links). Reporting: Reports → Acquisition → Traffic acquisition (filter *Organic Search*), Engagement → Landing pages, Search Console → Queries, Tech → Device, User → Demographics → City.
4. POPIA: publish a short privacy notice describing analytics and order data (recommended before enabling GA4).

### 4.7 Complete the business facts in Owner Admin *(highest local-SEO value)*
Owner Admin → Business settings. Everything entered here immediately appears on the site **and** in the structured data:
- **Phone** and **WhatsApp number** (international format, e.g. `+27 …`) and an **email** address.
- **Address**: the street address, stand number or a precise landmark description, exactly as it should appear everywhere (NAP consistency).
- **Opening hours**: use this exact JSON shape so search engines can read it:
  `{"Monday":"10:00-22:00","Tuesday":"10:00-22:00","Wednesday":"10:00-22:00","Thursday":"10:00-22:00","Friday":"10:00-23:00","Saturday":"10:00-23:00","Sunday":"closed"}`
  (the hours above are placeholders: enter your real hours).
- **Official social profiles** (Owner Admin → Website content → `social.facebook`, `social.tiktok`, `social.whatsapp`): only accounts you control.
- Then send Noctra Hours the **exact map pin** (share the location from Google Maps) so the map, the directions links and the `GeoCoordinates` can be switched from "Mapale Village" to the real pin.

### 4.8 Media
- **Hero video (10.8 MB):** re-export without the CapCut watermark, 1280 px wide (or 720 px portrait), H.264, ~6–10 s, target **under 3 MB**, then re-upload in Owner Admin. This is the single biggest speed improvement left.
- **`tem-chips.mp4`**: supply the chips footage for `public/assets/tem-chips.mp4` (see `docs/hero-asset-handoff.md`), or approve removing the layer.
- Replace stock imagery with authentic TEM photography over time (see 4.9).

### 4.9 Google Business Profile *(owner-only: creation and verification need the owner)*
1. At business.google.com, search for "TEM Pub & Grill" first. If a listing exists, **claim** it; do not create a duplicate.
2. **Name:** `TEM Pub & Grill` exactly (no keywords added).
3. **Categories (choose by what earns the most revenue):** primary **Pub** *or* **Grill**; secondary **Bakery**, **Restaurant**. Add **Takeout restaurant** only once ordering/collection is actually live.
4. **Location:** place the pin precisely and use the same address text as the website. Add phone, website `https://<domain>/` and hours that are identical to Owner Admin.
5. **Description** (draft, 600 characters; edit freely):
   > TEM Pub & Grill is a local pub, grill and bakery in Mapale Village, Mopani, Limpopo. From the grill come pork, beef, flame-grilled chicken, wings, pap and golden fries. The TEM Bakery makes bread, muffins, scones and fat cakes, with bulk orders available on request. The pub is a relaxed place to meet friends, play a game of pool and enjoy good company. More than a tavern: good food, good company and good times.
   *(Remove bulk orders or pool if they are not offered.)*
6. **Verification:** complete Google's method (video, postcard or phone). Only the owner can do this.
7. **Photos** (real, recent, well-lit, no stock): exterior and signage by day and night (helps people find you), entrance and parking, interior and bar, pool table, the grill in action, 6–10 plated dishes, the bakery counter and fresh bakes, staff at work (with consent), and events when they happen. Add 3–5 new photos a month.
8. Add the menu (or link the website), attributes and services that are true (e.g. dine-in), and a Q&A answer for each common question.
9. **Ethical reviews:** ask *every* customer, not only happy ones. Use the GBP "Ask for reviews" link on a QR card at the counter, on receipts and in WhatsApp order confirmations. No incentives, no review gating, no staff or family reviews, never buy reviews. Reply politely to every review, positive and negative, within a few days.

### 4.10 Citations and local authority (manual, quality over quantity)
Keep name, address and phone **identical** everywhere: Bing Places for Business, Apple Business Connect, an official Facebook Page (and TikTok if active), TripAdvisor (free owner listing), OpenStreetMap (add or correct the point of interest), and genuine local community pages, groups and event listings around Mapale and Mopani. Avoid paid link schemes, mass-submission services and spam directories.

---

## 5. Blocked

| Item | Blocked by |
|---|---|
| Canonical domain, HTTPS/www rules, DNS verification | No registered domain; no Cloudflare dashboard/DNS access |
| Search Console property, sitemap submission, URL inspection, indexing status, crawl errors, CWV field data | No domain; no authorised Google account |
| Bing Webmaster Tools, IndexNow submission | No domain |
| Google Business Profile audit, creation, verification | Owner-only; no listing access |
| GA4 data | No measurement ID or GA account |
| Phone, address, hours, map pin, geo coordinates in content and schema | Not supplied (fields are empty) |
| Rich Results Test / PageSpeed Insights on production | No production URL (local Lighthouse used instead) |
| Department landing pages | See 6.1: content is not yet confirmed |

---

## 6. Recommended next improvements
1. **Department pages (after the owner confirms the content):** `/kitchen-and-grill`, `/bakery` (with bulk orders), `/pub` and `/find-us`, each pre-rendered at build time with unique copy, real photos and its own sitemap entry. These were deliberately **not** created now, because the menu photography is still largely stock and the core facts (hours, address, ordering) are unconfirmed; thin pages would act as doorway pages.
2. **Pre-render the full homepage at build time** from published Supabase data, so the menu text is in the initial HTML.
3. **Responsive images:** serve product and hero images at sized `srcset` widths (Supabase Storage image transformations or pre-generated sizes); replace remaining stock imagery.
4. **Events:** once real events are published in Owner Admin, add `Event` structured data per event.
5. **Accessibility:** Lighthouse flags very small text (5.5–10 px) in the bakery cards, transition copy and footer; raise to at least 12 px.
6. **Privacy notice page** (POPIA) and an "Information Officer" contact.
7. Remove the hard-coded `tem-pub-and-grill.pages.dev` fallbacks in the edge functions once `TEM_ALLOWED_ORIGIN` is set.
