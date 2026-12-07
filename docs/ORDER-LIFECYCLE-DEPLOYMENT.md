# Order lifecycle: deployment steps

The website and portals already handle the case where these steps are not done yet:
ordering, menus and the portals keep working, and the new features show a
"needs the latest database update" message instead of failing. To switch the
features on, someone with access to TEM's Supabase project must do the following.

## 1. Apply the database migration

`supabase/migrations/20261206120000_tem_order_lifecycle.sql`

```
supabase db push            # or paste the file into the Supabase SQL editor
```

It only adds things:
- `products.options`: preference groups such as "Sauce: With sauce / No sauce", edited in **Admin → Menu & prices**.
- `order_items.options` / `item_note`: the customer's choices, priced by the database and not by the browser.
- One-time 6-digit **collection codes**:
  - Generated with a cryptographic random source.
  - Only a bcrypt hash is stored, in `private.tem_collection_codes`, which no browser role can read.
- RPCs:
  - `verify_tem_collection`: five wrong codes lock the order for 15 minutes; the order must be ready and paid.
  - `override_tem_collection`: owner or manager only, with a recorded reason.
  - `record_tem_counter_payment`: owner or manager only.
  - `set_tem_product_availability`: any staff member, availability only.
  - `log_tem_order_contact`.
- `order_events`: an audit trail of collection attempts, overrides, counter payments and WhatsApp contacts.

## 2. Deploy the updated Edge Functions

```
supabase functions deploy payfast-checkout payfast-itn payfast-status tem-order-status tem-staff-admin tem-owner-bootstrap
```

- `payfast-itn`: **bug fix**. The signature check compared an un-awaited Promise, so every PayFast notification was rejected and orders could never be marked paid automatically.
- `payfast-checkout`: forwards item preferences and returns the collection code once, so the customer's device can keep it.
- `tem-order-status`:
  - An order protected by a code can only be completed through the code check or a manager override.
  - Unpaid orders cannot be completed.
  - The "ready" email reminds the customer to bring their code.
- `payfast-status`: also returns the order's progress, for the customer's order tracker.
- `tem-staff-admin`: the owner can list and remove a team member's authenticators (lost phone).

## 3. Optional: reupload the hero video

The current kitchen-heading video was uploaded before uploads set a cache lifetime, so Supabase serves it with `cache-control: private, no-cache`. The site's service worker now keeps a copy on each visitor's device after the first visit. Reuploading it from **Admin → Website content** also lets the CDN cache it.
