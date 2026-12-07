# TEM Pub & Grill: Social Commerce Playbook

Prepared 7 December 2026 by Noctra Hours (digital development provider) for TEM Pub & Grill.

Status labels:
- **VERIFIED**: checked in code, in the live database or in a browser test on 7 Dec 2026.
- **PARTIAL**: works, with a stated gap.
- **INFERRED**: reasoned from evidence, not directly tested.
- **PROPOSED**: recommended, not built.
- **BLOCKED**: needs something only TEM can provide.

Live site: `https://tem-pub-and-grill.officialdawg25.workers.dev`
- It deploys automatically from the `main` branch.
- The brief names `tem-pub-and-grill.pages.dev`. That address could not be reached from the test environment, so it is unverified. Use the workers.dev address, or a custom domain once one is connected, in all posts.

---

## 1. Infrastructure audit

| Area | Finding | Status |
|---|---|---|
| Architecture | React 19 + Vite single-page site on Cloudflare Workers static assets; Supabase for data, auth, storage and edge functions | VERIFIED |
| Catalogue | 10 published, available, priced products (see table below); no demo items are live | VERIFIED |
| Kitchen & Grill | Beef Stew, Fries, Chicken Wings, Grilled Pork, Grilled Beef, with filter tabs | VERIFIED |
| Bakery | Vanilla Muffins, Chocolate Muffins, White Bread, Scones, Fat Cakes, plus the cinematic story and the bulk-quote request | VERIFIED |
| TEM Pub | Cinematic "Good friends. Good times." sequence and an event enquiry; no pub drinks are on the menu | VERIFIED |
| Media | Owner-uploaded product photos and one uploaded hero video (11.6 MB) in Supabase storage; uploads allowed up to 20 MB (images, mp4, webm) | VERIFIED |
| Cart | Persistent basket saved in the browser (`tem-cart-v1`), with options and notes | VERIFIED |
| Checkout | Single checkout via PayFast (`payfast-checkout` edge function); an order is marked paid only after PayFast's server notification (ITN); collection code; order tracker | VERIFIED (code). PayFast secrets were unset at last check, so live payment is BLOCKED until they are added |
| Ordering switches | `orders_enabled` = on, `collection_enabled` = on, `delivery_enabled` = off | VERIFIED |
| Staff and owner portals | Separate owner and staff logins (both can be signed in at once); live order board with statuses; staff can WhatsApp a customer with prepared templates | VERIFIED |
| Mobile | Mobile basket bar, safe-area handling, fluid type; tested at Pixel 7 size | VERIFIED |
| SEO | Static structured data and SEO validation in CI (`npm run seo:check`) | VERIFIED |
| Analytics | GA4 code exists and is POPIA consent-gated, but **no GA4 measurement ID is set in the live build**, so nothing is collected today | BLOCKED (ID needed) |
| Meta Pixel / TikTok Pixel | Not installed | PROPOSED (see section 11) |
| Business details | WhatsApp number set (076 264 6810). Phone, email, address and opening hours are **empty** in Settings | PARTIAL |
| Social accounts | No Facebook or TikTok URLs saved in Site content (`social.facebook`, `social.tiktok`) | BLOCKED (TEM to add) |
| Existing WhatsApp links (bulk quote, events, contact) | Built `wa.me/0762646810`, which WhatsApp cannot open (it needs the 27… international format). **Fixed in this release** | VERIFIED (fixed) |

### Current products and website prices (from the live database)

| Product | Department | Price | Product link |
|---|---|---|---|
| Vanilla Muffins | Bakery | R 5,99 | `/?product=vanilla-muffins` |
| Chocolate Muffins | Bakery | R 5,99 | `/?product=chocolate-muffins` |
| White Bread | Bakery | R 9,99 | `/?product=white-bread` |
| Scones | Bakery | R 9,99 | `/?product=scones` |
| Fat Cakes | Bakery | R 3,50 | `/?product=vetkoek` |
| Beef Stew | Kitchen | R 29,99 | `/?product=beef-stew` |
| Fries | Kitchen | R 24,99 | `/?product=fries` |
| Chicken Wings | Grill | R 49,99 | `/?product=wings` |
| Grilled Pork | Grill | R 29,99 | `/?product=pork` |
| Grilled Beef | Grill | R 29,99 | `/?product=beef` |

Prices and availability come from the admin portal. The site reads them live, so when the owner changes them, every link stays correct.

---

## 2. What was built in this release

| Feature | Detail | Status |
|---|---|---|
| Product deep links | `/?product=<slug>` scrolls to the department and opens the product. Clicking any product photo also opens it and puts its link in the address bar | VERIFIED (Android and desktop) |
| Product detail panel | Photo, name, real price, quantity, item total, Add to basket, **Ask on WhatsApp**, **Share** (phone share sheet, or copy link on desktop) | VERIFIED |
| Product → WhatsApp | Message includes product name, quantity, website price, product link and campaign reference | VERIFIED |
| Basket → WhatsApp | "Send this basket on WhatsApp" lists each item with options and notes, line prices, subtotal and the collection/delivery note. The basket is **not** cleared, and the message says the order is not placed until TEM confirms | VERIFIED |
| Floating WhatsApp button | Official WhatsApp glyph and green. Bottom right; on mobile it sits above the basket bar. Hidden while the basket, a product or the cookie banner is open | VERIFIED |
| Number format fix | `0762646810` → `wa.me/27762646810` on every WhatsApp link | VERIFIED |
| Campaign capture | `utm_source`, `utm_medium`, `utm_campaign` and `utm_content` are saved for 30 days. No click IDs or personal data are kept | VERIFIED |
| Campaign reference in WhatsApp | e.g. `Ref: tiktok · wings-launch`, so staff can tell which post started a chat | VERIFIED |
| Analytics events | `view_item` (product opened). `whatsapp_click` with `wa_context` (floating / product / basket / bulk / event / contact), `wa_items` and campaign. Plus the existing `add_to_cart`, `begin_checkout`, `order_submission` and `purchase` (server-confirmed only) | PARTIAL: wired and consent-gated, but no data until a GA4 ID is set |
| Basket list fix | Basket items were being squeezed out of view in the drawer (an existing bug). Fixed | VERIFIED |

Opening WhatsApp never creates an order, marks anything paid or empties the basket.

---

## 3. "/brag" capability assessment

- **BLOCKED:** no skill called "brag" is installed in this workspace, so nothing was generated with it and its capabilities could not be inspected.
- If TEM has access to it elsewhere, install it and run the shot lists in section 5 through it.
- **Alternatives:**
  - Film on a phone at 1080×1920 (4K if available), 30 or 60 fps.
  - Edit in CapCut (free, and TikTok-native). CapCut's built-in commercial music library avoids copyright problems.
  - Use Canva for Facebook feed graphics.
- **No video or image assets were generated in this release.** Every concept below uses TEM's own products and must be filmed with TEM's own food.

---

## 4. Facebook and TikTok strategy

**Positioning:** "Fire-grilled plates and fresh bakes, ready when you are." TEM is Mapale Village's place for grill, bakery and good company. Use only what is true: the products above, collection at TEM, and WhatsApp ordering.

### TikTok (discovery engine)
- Native vertical 9:16, 7–20 seconds, with the hook in the first 1–2 seconds.
- Real kitchen sound first; music low or none.
- Faces and hands are better than graphics. Post 4–5 a week.
- Put the product link in the bio (link-in-bio, or the website once TikTok allows links on the account) and say "link in bio" on screen.
- Reply to comments with video replies; they are cheap content.

### Facebook (community and repeat orders)
- **Reels:** a re-edit of the TikTok cut. Remove TikTok watermarks (export from CapCut without the watermark).
- **Feed posts:** one clean photo or a carousel with the **direct product link in the post**. Facebook rewards links less than video, so put the link in the first comment as well.
- **Stories:** daily "what's on the fire today", using the link sticker → product link.
- **Local groups:** share only where group rules allow business posts. Do not spam.

### Mobile-safe areas (both platforms)
- Keep text and the product inside the centre safe zone: roughly 150 px clear at the top, 320 px at the bottom and 120 px on the right of a 1080×1920 frame. The platform buttons and captions cover these areas.

### Five content pillars and weekly mix (about 5 TikToks and 5 Facebook posts a week)
| Pillar | Share | Example |
|---|---|---|
| Appetite | 35% | Wings glaze close-up, meat on the fire |
| Product discovery | 20% | "Did you know TEM bakes scones?" |
| Brand personality | 15% | Opening up, the team, the fire being lit |
| Community and entertainment | 10% | Pub atmosphere and genuine guests (with permission) |
| Direct conversion | 20% | "2 taps to order wings: link in bio" |

---

## 5. Content production system: campaign template + 10 starter concepts

Every campaign card has these fields:
- Objective, audience, product, concept, hook (0–2 s).
- Shot list, sequence, edit direction, on-screen text, voice-over.
- Captions: TikTok / Facebook.
- Hashtags, CTA, website link, WhatsApp, metric.

UTM format for every link:
`https://tem-pub-and-grill.officialdawg25.workers.dev/?product=<slug>&utm_source=<tiktok|facebook|instagram|whatsapp>&utm_medium=<social|paid|story|bio>&utm_campaign=<campaign>&utm_content=<post-id>`

### C1: "The Glaze" (Chicken Wings): direct conversion
- **Objective:** wing orders.
- **Audience:** locals aged 18–40 near Mapale.
- **Hook:** a 1-second macro of glaze hitting hot wings, with the sizzle loud.
- **Shots:**
  1. Wings on the grill (top-down).
  2. Brush glaze (macro, 60 fps slow-mo).
  3. Flip with tongs.
  4. Plate drop.
  5. Hand pulls a wing apart.
  6. End card: "Chicken Wings · R 49,99 · order in 2 taps".
- **Edit:** cuts on the sizzle beats; 12 s; no music for the first 3 s.
- **On-screen text:** "Fresh off TEM's fire" → "R 49,99" → "Link in bio".
- **TikTok caption:** "The glaze hits different 🔥 Chicken Wings, R 49,99. Order via the link in bio or WhatsApp 076 264 6810. #TEMPubAndGrill #Mapale #Limpopo #chickenwings #braai #SouthAfricanFood"
- **Facebook caption:** "Wings, straight off the fire. 🔥 R 49,99, ready for collection at TEM. Order here: [link] or tap WhatsApp to chat."
- **Link:** `/?product=wings&utm_source=tiktok&utm_medium=social&utm_campaign=wings-glaze`
- **Metric:** link clicks → `view_item` (wings) → add_to_cart / WhatsApp (product) → orders.

### C2: "Out of the Oven" (Scones): discovery
- **Hook:** the oven door opens and steam rolls out.
- **Shots:** tray out; break a scone open; butter melts; pack of scones; end card.
- **Text:** "Baked at TEM this morning." Use only if they were. Otherwise: "Fresh from TEM's bakery."
- **Link:** `/?product=scones&utm_campaign=bakery-scones`
- **Metric:** product views and saves.

### C3: "Fat Cake Friday" (Fat Cakes): habit or ritual
- **Hook:** dough hits the oil.
- **Shots:** frying; golden flip; draining; a stack in a bag.
- **Caption:** "R 3,50 each". Make "Friday" a recurring series only if TEM bakes them on Fridays.
- **Link:** `/?product=vetkoek&utm_campaign=fatcake-friday`

### C4: "The Cut" (White Bread): satisfying sound (ASMR)
- **Hook:** the knife crunches through the crust.
- **Shots:** loaf on the board; 3 slices; the crumb in close-up.
- **Link:** `/?product=white-bread&utm_campaign=bread-cut`

### C5: "Fries Fall" (Fries)
- **Hook:** fries poured from the basket in slow motion.
- **Shots:** the fryer lifts; shake; salt; pour into the box; with sauce and without (the real options).
- **Link:** `/?product=fries&utm_campaign=fries-pour`

### C6: "From Fire to Plate" (Grilled Pork / Grilled Beef)
- **Hook:** fat flare on the coals.
- **Shots:** meat on the grill; turn; rest; slice; plated with sides that are actually served.
- **Link:** `/?product=pork` or `/?product=beef`
- **Metric:** compare pork against beef engagement.

### C7: "Comfort Bowl" (Beef Stew)
- **Hook:** the ladle lifts and steam rises.
- **Shots:** the pot simmers; ladle into a bowl; spoon in.
- **Text:** "R 29,99 · warm, slow-cooked". Use "slow-cooked" only if it is.
- **Link:** `/?product=beef-stew&utm_campaign=stew-comfort`

### C8: "Muffin Choice" (Vanilla vs Chocolate Muffins): engagement
- **Hook:** two muffins side by side: "Pick one."
- **Shots:** break each open.
- **CTA:** "Comment V or C". Pin a comment with both links.
- **Links:** `/?product=vanilla-muffins`, `/?product=chocolate-muffins`

### C9: "Lighting the Fire" (brand personality)
- **Hook:** a match strikes. This echoes the website's own match imagery.
- **Shots:** coals catch; the team prepares; open sign.
- **CTA:** "See today's menu" → `/#grill-menu`

### C10: "Good Friends. Good Times." (pub and community)
- **Hook:** glasses clink.
- **Shots:** genuine evening atmosphere only, with signed or verbal consent from anyone recognisable.
- **CTA:** "Planning a get-together? WhatsApp us." → event enquiry.
- **Metric:** WhatsApp clicks with `wa_context=event`.

**Hashtags (rotate 3–5; never stuff):** #TEMPubAndGrill #Mapale #Mopani #Limpopo #LimpopoFood #braai #SouthAfricanFood #shisanyama (only if it describes TEM fairly) #bakery #foodtok

**Sound:** natural kitchen sound, CapCut or TikTok commercial-licensed library tracks, or no music. Never use chart songs in paid ads or Facebook business posts.

---

## 6. WhatsApp Business architecture

| Option | Cost | Fit for TEM today |
|---|---|---|
| Click-to-chat links (`wa.me`) | Free | **Chosen.** Built into the website now |
| WhatsApp Business app (phone) | Free | **Recommended.** Run 076 264 6810 on it |
| Business app catalogue | Free | Optional mirror of the 10 products; the website stays the source of prices |
| Business Platform / Cloud API | Per-conversation fees + developer work + Meta verification | **Not yet.** Revisit when order volume makes manual replies slow |

### Set-up on the TEM phone (BLOCKED: TEM must do this)
1. Install **WhatsApp Business** on the phone that holds 076 264 6810 (it migrates the existing chats).
2. Fill in the Business profile: name "TEM Pub & Grill", category, address and hours. Use only real details.
3. Add **Labels:** New enquiry · Awaiting payment · Paid · Preparing · Ready · Collected · Bulk quote.
4. Add **Quick replies.** Wording is below; adjust it to real hours and policies.

### Message workflow (manual, using quick replies)
| Step | Shortcut | Message |
|---|---|---|
| Greeting (automatic greeting message) | — | "Hi! Thanks for messaging TEM Pub & Grill 🔥 We'll reply as soon as we can. To order straight away: https://tem-pub-and-grill.officialdawg25.workers.dev" |
| Away message | — | Set to TEM's real opening hours |
| Availability | `/avail` | "Thanks! [item] is available today. Shall I place it for you? You can also pay online here: [product link]" |
| Website order | `/pay` | "Please add it to your basket on our website and check out there; you'll get a secure PayFast payment and a collection code: [link]" |
| Received | `/got` | "Got it ✅ Your order: [items], total R[x]. We'll confirm when it's on the fire." |
| Preparing | `/fire` | "Your order is being prepared 🔥" |
| Ready | `/ready` | "Your order is ready for collection at TEM. Please bring your collection code." |
| Feedback | `/thanks` | "Thanks for choosing TEM! How was everything? Your feedback helps us." (Ask for public reviews only on genuine platforms, never incentivised) |

### Recommended rule
WhatsApp is for questions and convenience. **Paid orders go through the website checkout.** That gives PayFast verification, a collection code and the staff order board. Payment taken any other way should be recorded by the owner. Never treat an opened chat as a sale.

**Staff portal (VERIFIED):**
- The order board already has a WhatsApp button per order, with status templates. Staff send updates to customers who ordered online from there.
- No second order system was created.

**PROPOSED (later):**
- Automatic WhatsApp status messages through the Cloud API, triggered from `tem-order-status`.
- This needs a Meta Business account, a verified number and approved message templates. Cost is per conversation, so evaluate it after one month of real volume.

---

## 7. Conversion and mobile

| Item | Status |
|---|---|
| Direct product links for every product | VERIFIED |
| Department landing via anchors: `/#grill-menu`, `/#bakery-story`, `/#bakery-collection`, `/#pub-transition`, `/#find-tem` | VERIFIED (existing sections) |
| Separate campaign landing pages | PROPOSED, not built. Product links already land on the exact product. Extra near-duplicate pages would add maintenance and risk doorway-page SEO issues |
| Product-specific link previews (Facebook or WhatsApp showing the product photo) | PROPOSED. The site sends one shared preview image. A small Cloudflare Worker could inject per-product Open Graph tags. Until then, attach the photo or video to the post itself |
| Persistent basket, clear buttons, mobile basket bar | VERIFIED |
| Opening hours / address / phone shown on the site | BLOCKED: fields empty in Settings |
| Reviews, testimonials, trust badges | Not added: none supplied. Never fabricate |

---

## 8. Sales psychology by audience

| Audience | Approach | Mechanism |
|---|---|---|
| First-time viewer | Appetite + "2 taps to order" | Product link, WhatsApp |
| Viewer who did not click | Repeat the same product in a new angle within 7 days | Organic repetition; retargeting video viewers once ads start |
| Product visitor who did not buy | Retarget with that product's clip + price | Meta/TikTok pixel (PROPOSED) |
| WhatsApp contacts | Broadcast lists, only to customers who **opted in**; 1–2 a week maximum | Business app broadcast |
| Regulars | Make "Fat Cake Friday" and similar series a habit, but only if true | Consistency |

**Urgency:** only genuine limits ("only today's batch", "while stock lasts") when they are actually true. **No fake countdowns, false discounts or invented scarcity.**

---

## 9. 30-day content calendar

Weeks start Monday. Adjust days to TEM's real hours and product availability.
- **TT** = TikTok; **FB-R** = Facebook Reel; **FB-P** = Facebook feed post; **ST** = Facebook Story.
- Links omit the domain; add the UTM tags from section 5.

| Day | Platform | Format | Product / dept | Objective | Concept / hook | CTA → link |
|---|---|---|---|---|---|---|
| 1 Mon | — | Plan | — | Plan, shot list for C1–C3 | — | — |
| 2 Tue | — | Shoot | Wings, scones, fat cakes | Batch film | — | — |
| 3 Wed | TT + FB-R | Video | Wings (C1) | Conversion | Glaze macro | Link in bio → `?product=wings` |
| 4 Thu | FB-P | Photo | Scones | Discovery | "TEM bakes scones" | Post link → `?product=scones` |
| 5 Fri | TT + FB-R | Video | Fat Cakes (C3) | Habit | Dough hits oil | `?product=vetkoek` |
| 6 Sat | ST + TT | Behind the scenes | Fire (C9) | Brand | Match strike | `/#grill-menu` |
| 7 Sun | — | Review | — | Check GA4 + WhatsApp labels | — | — |
| 8 Mon | — | Plan | Bread, fries | — | — | — |
| 9 Tue | — | Shoot | Bread, fries, muffins | — | — | — |
| 10 Wed | TT + FB-R | Video | White Bread (C4) | Discovery | Crust crunch | `?product=white-bread` |
| 11 Thu | TT | Video | Fries (C5) | Conversion | Slow-mo pour | `?product=fries` |
| 12 Fri | FB-P + ST | Carousel | Weekend grill | Conversion | Pork + beef + wings | `/#grill-menu` |
| 13 Sat | TT + FB-R | Video | Muffins (C8) | Engagement | "Pick one" | Pinned links |
| 14 Sun | — | Review | — | Best hook of week 2 | — | — |
| 15 Mon | — | Plan | Pork, beef, stew | — | — | — |
| 16 Tue | — | Shoot | Grill + stew | — | — | — |
| 17 Wed | TT + FB-R | Video | Grilled Pork (C6) | Conversion | Fat flare | `?product=pork` |
| 18 Thu | FB-P | Photo | Beef Stew (C7) | Discovery | Steam lift | `?product=beef-stew` |
| 19 Fri | TT + FB-R | Video | Grilled Beef (C6b) | Conversion | Slice reveal | `?product=beef` |
| 20 Sat | ST + FB-P | Video | Pub (C10) | Community | Glasses clink (with consent) | WhatsApp → event enquiry |
| 21 Sun | — | Review | — | Compare pork vs beef | — | — |
| 22 Mon | — | Plan | Week 1–3 winners | — | — | — |
| 23 Tue | — | Shoot | Re-shoot best performer, new angle | — | — | — |
| 24 Wed | TT + FB-R | Video | Best product v2 | Conversion | Hook variant B | Product link |
| 25 Thu | FB-P | Photo | Bulk bakery | Discovery | "Ordering for a function?" | WhatsApp bulk quote |
| 26 Fri | TT + FB-R | Video | Fat Cakes v2 | Habit | Bag-stack reveal | `?product=vetkoek` |
| 27 Sat | TT | Video | Team / reply to a comment | Brand | Video reply | `/#grill-menu` |
| 28 Sun | — | Review | — | Month report (section 10) | — | — |
| 29 Mon | ST | Story | Full menu | Conversion | "Everything's online" | `/` |
| 30 Tue | — | Shoot + plan month 2 | — | — | — | — |

Sustainable load: about 4 TikToks, 4 Facebook posts and 2–3 Stories a week, from one shoot day.

**Publishing tools:**
- Meta Business Suite (free) can schedule Facebook posts and Reels.
- TikTok supports scheduling from TikTok Studio on desktop.
- **Neither is configured or tested yet** (BLOCKED: needs TEM's account access).

---

## 10. Tracking and attribution

**Funnel and how each step is measured:**

| Funnel step | Source |
|---|---|
| Impression, reach, video views, engagement | TikTok Analytics and Meta Business Suite (platform-reported) |
| Website session (with campaign) | GA4, via UTM tags |
| Product view | GA4 `view_item` |
| Add to basket | GA4 `add_to_cart` |
| Checkout started | GA4 `begin_checkout` |
| WhatsApp enquiry | GA4 `whatsapp_click`, plus `wa_context` and the "Ref:" line in the chat |
| Order submitted | GA4 `order_submission` |
| Completed purchase | GA4 `purchase`, sent only after PayFast confirms payment server-side; also the admin orders list |
| Repeat customer | Admin orders, matched by phone/email (owner-side) |

**Keep these separate in reports:**
- Clicks and WhatsApp chats are **enquiries**, not sales.
- `begin_checkout` is not a sale.
- Only `purchase` and PayFast-confirmed orders count as revenue.

### To switch analytics on (BLOCKED: GA4 ID needed)
1. Create a GA4 property and copy the `G-XXXXXXX` measurement ID.
2. In Cloudflare (Workers → tem-pub-and-grill → Settings → Build → variables), add `VITE_GA_MEASUREMENT_ID=G-XXXXXXX`, then redeploy.
3. In GA4, mark `purchase`, `whatsapp_click` and `order_submission` as key events.
4. Add custom dimensions `wa_context` and `campaign_name`.

**Note:** visitors are asked for consent (POPIA). Decliners are not counted, so numbers will be lower than true traffic.

### PROPOSED: order-level attribution
- Save the visitor's campaign (already captured in the browser) onto the order at checkout. This lets the admin portal show "orders and revenue by campaign".
- It needs one nullable `attribution` column on `orders` and a small change to the `payfast-checkout` function.
- **Not done**, because it touches the payment path. Approve it and it can be added.

**Meta Pixel / TikTok Pixel:** PROPOSED for when paid ads start.
- Both need the TEM ad account IDs and must sit behind the same cookie consent, with a separate "marketing" choice.
- Not installed now, to avoid tracking without a use.

### Monthly report (one page)
- Views, reach and engagement per platform.
- Sessions per `utm_source`.
- Product views per product.
- Add-to-cart, checkouts, WhatsApp enquiries by context.
- Paid orders and revenue.
- Best and worst post.
- Next month's changes.

---

## 11. Paid advertising

### Readiness checklist before spending anything
- [x] Product links work on mobile.
- [x] Prices on the site match the admin.
- [x] WhatsApp opens the correct number.
- [ ] PayFast live credentials set and one real test payment made.
- [ ] GA4 ID set and `purchase` seen in GA4 DebugView.
- [ ] Opening hours and address filled in.
- [ ] Facebook Page and TikTok account linked in Site content.

### Controlled 30-day test: about R 3 000 total (suggestion; adjust to TEM's budget)

| Campaign | Platform | Budget | Goal | Success measure |
|---|---|---|---|---|
| Local awareness | Meta (Reels placements), about 15 km radius | R 600 | Cheap local reach of the best organic video | Cost per 1 000 local reach; profile visits |
| Product discovery | TikTok (check the current minimums in TikTok Ads Manager) | R 900 | Traffic to the strongest product link | Cost per `view_item` |
| Direct sales | Meta, website traffic or sales objective | R 900 | Orders of the top product | Cost per paid order (needs GA4 + pixel) |
| Retargeting | Meta, video viewers + site visitors | R 300 | Bring back people who watched or viewed | Return-visit orders |
| Promotions | Only if TEM authorises a real offer | R 300 reserve | — | — |

- **Rules:**
  - Use the organic videos that already perform best as ads.
  - Change one thing at a time.
  - Pause any ad set that has spent about R 300 with zero product views.
- **No sales or return on ad spend can be guaranteed.** Judge on cost per paid order against the gross margin per order.

---

## 12. Testing and verification report (7 Dec 2026, local production build)

Browser automation tested on Pixel 7 (Android) emulation and 1440×900 desktop. The live site was checked after deployment (see the handover message).

| Test | Result |
|---|---|
| `/?product=wings&utm_source=tiktok…` opens the Chicken Wings panel | Pass (Android, desktop) |
| `/?product=scones` opens Scones; closing removes `product` and keeps the UTM tags | Pass |
| Unknown product slug opens nothing and causes no error | Pass |
| Product WhatsApp link → `wa.me/27762646810` with name, quantity 2, R 49,99, link and `Ref: tiktok · wings-launch` | Pass |
| Basket WhatsApp message: 2 × Chicken Wings, R 99,98, subtotal, "Collection at TEM" | Pass |
| Basket kept after preparing the WhatsApp message; basket saved in the browser | Pass |
| Campaign saved (`source tiktok, campaign wings-launch, landing product:wings`) | Pass |
| Floating button visible and not covering the mobile basket bar | Pass (screenshot inspected) |
| PayFast checkout form still shown below the basket | Pass (form renders; a payment was not made) |
| `/admin` and `/staff` load | Pass |
| No JavaScript errors | Pass |
| TypeScript, production build, SEO validation | Pass |
| Facebook / TikTok in-app browser opening of links | Not tested: needs real posts. Test by posting a link privately (only-me) first |
| Opening WhatsApp on a real phone | Not tested here (the test browser blocks wa.me). The link format is the official `wa.me` format |
| GA4 events actually received | Not testable: no GA4 ID |

---

## 13. Remaining blockers (TEM action needed)

1. **PayFast live keys:** set the merchant secrets in Supabase, then make one real test payment.
2. **GA4 measurement ID:** see section 10.
3. **Settings:** add opening hours, address, phone and email.
4. **Social accounts:** add the Facebook Page and TikTok profile URLs in Site content (`social.facebook`, `social.tiktok`). They appear in the site footer automatically.
5. **WhatsApp Business app:** set up on 076 264 6810 with labels and quick replies (section 6).
6. **Content:** shoot the first batch (C1–C3) with TEM's real food. Get consent from anyone filmed.
7. **Account access:** posting, scheduling and ads need TEM to grant access. Nothing has been published.
8. **Approvals:**
   - order-level attribution (section 10)
   - per-product link previews (section 7)
   - pixels when ads start
