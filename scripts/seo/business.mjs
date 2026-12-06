// Single source of truth for the business facts that are published in static
// HTML, Open Graph tags and JSON-LD at build time.
//
// RULE: only facts confirmed by the owner (or already published by the owner
// in the TEM admin portal) belong here. Contact details, street address, GPS
// coordinates and opening hours are intentionally absent: at the time of
// writing they are empty in `business_settings`. When the owner enters them in
// the admin portal, the runtime structured-data layer
// (src/lib/structuredData.ts) adds them automatically; nothing here needs to
// change.

export const BUSINESS = {
  name: "TEM Pub & Grill",
  // Published by the owner as business_settings.tagline.
  slogan: "More than a Tavern.",
  locality: "Mapale Village",
  district: "Mopani",
  region: "Limpopo",
  countryCode: "ZA",
  countryName: "South Africa",
  language: "en-ZA",
  locale: "en_ZA",
  themeColor: "#171615",
};

export const SEO_COPY = {
  // ~60 characters: brand first, then the genuine offering and the locality.
  title: "TEM Pub & Grill | Grill, Bakery & Pub in Mapale Village, Mopani",
  // ~155 characters. Every claim is backed by owner-published site content.
  description:
    "TEM Pub & Grill in Mapale Village, Mopani (Limpopo): flame-grilled meat and wings, a fresh bakery and a friendly pub. Good food, good company, good times.",
  ogImageAlt: "TEM Pub & Grill wordmark: good food, good company, good times",
};

const PREVIEW_HOST = /(^|\.)(pages\.dev|workers\.dev|localhost)$|^127\.|^0\.0\.0\.0$/i;

/**
 * Resolve the canonical production origin from the build environment.
 * Returns `null` (and canonical-dependent output is skipped) unless a real
 * HTTPS business domain is configured. A Cloudflare preview hostname is never
 * accepted as the canonical business domain.
 */
export function resolveSiteUrl(env, log = console) {
  const raw = String(env.VITE_SITE_URL || env.SITE_URL || "").trim();
  if (!raw) {
    log.warn?.("[tem-seo] VITE_SITE_URL is not set: canonical URLs, sitemap.xml and absolute Open Graph URLs are omitted from this build.");
    return null;
  }
  let url;
  try { url = new URL(raw); } catch {
    throw new Error(`[tem-seo] VITE_SITE_URL is not a valid URL: ${raw}`);
  }
  if (url.protocol !== "https:") throw new Error("[tem-seo] VITE_SITE_URL must use https://");
  if (PREVIEW_HOST.test(url.hostname)) {
    log.warn?.(`[tem-seo] Ignoring VITE_SITE_URL=${raw}: preview/development hosts cannot be the canonical business domain.`);
    return null;
  }
  return url.origin + "/";
}
