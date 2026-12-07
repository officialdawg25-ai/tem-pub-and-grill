// Consent-gated Google Analytics 4 for TEM Pub & Grill.
//
// * Nothing loads unless VITE_GA_MEASUREMENT_ID is configured at build time
//   AND the visitor has explicitly accepted analytics cookies (POPIA).
// * Advertising storage/personalisation is always denied.
// * Each event is sent at most once per real user action; `purchase` is sent
//   only for a PayFast payment the server has confirmed as paid, and only once
//   per order number.

import { readAttribution } from "./social";

type GtagArgs = [string, ...unknown[]];
declare global {
  interface Window { dataLayer?: unknown[]; gtag?: (...args: GtagArgs) => void }
}

const MEASUREMENT_ID = String(import.meta.env.VITE_GA_MEASUREMENT_ID || "").trim();
const CONSENT_KEY = "tem-analytics-consent-v1";
const PURCHASES_KEY = "tem-analytics-purchases-v1";

export type AnalyticsConsent = "granted" | "denied" | null;
export const analyticsConfigured = /^G-[A-Z0-9]{4,}$/.test(MEASUREMENT_ID);

let loaded = false;
const listeners = new Set<(consent: AnalyticsConsent) => void>();

export function getAnalyticsConsent(): AnalyticsConsent {
  if (!analyticsConfigured) return null;
  try {
    const value = window.localStorage.getItem(CONSENT_KEY);
    return value === "granted" || value === "denied" ? value : null;
  } catch { return null; }
}

export function setAnalyticsConsent(consent: Exclude<AnalyticsConsent, null> | null) {
  try {
    if (consent) window.localStorage.setItem(CONSENT_KEY, consent);
    else window.localStorage.removeItem(CONSENT_KEY);
  } catch { /* storage unavailable: treat as session-only choice */ }
  if (consent === "granted") loadAnalytics();
  if (consent !== "granted" && loaded) window.gtag?.("consent", "update", { analytics_storage: "denied" });
  listeners.forEach(listener => listener(consent));
}

export function onAnalyticsConsentChange(listener: (consent: AnalyticsConsent) => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function loadAnalytics() {
  if (!analyticsConfigured || loaded) return;
  loaded = true;
  window.dataLayer = window.dataLayer || [];
  // gtag.js requires the `arguments` object, not a spread array.
  window.gtag = function gtag() { window.dataLayer!.push(arguments); } as Window["gtag"];
  window.gtag!("consent", "default", { analytics_storage: "granted", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" });
  window.gtag!("js", new Date());
  // One automatic page_view per page load (the site has no client-side route changes).
  window.gtag!("config", MEASUREMENT_ID, { allow_google_signals: false, allow_ad_personalization_signals: false });
  const script = document.createElement("script");
  script.async = true;
  script.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(MEASUREMENT_ID);
  document.head.appendChild(script);
}

export function track(event: string, params: Record<string, unknown> = {}) {
  if (!loaded || getAnalyticsConsent() !== "granted") return;
  window.gtag?.("event", event, params);
}

export type AnalyticsItem = { item_id: string; item_name: string; item_category?: string; price?: number; quantity?: number };

export function trackPurchaseOnce(transactionId: string) {
  if (!transactionId) return;
  try {
    const seen: string[] = JSON.parse(window.localStorage.getItem(PURCHASES_KEY) || "[]");
    if (seen.includes(transactionId)) return;
    if (!loaded || getAnalyticsConsent() !== "granted") return;
    track("purchase", { transaction_id: transactionId, currency: "ZAR" });
    window.localStorage.setItem(PURCHASES_KEY, JSON.stringify([...seen, transactionId].slice(-50)));
  } catch { /* never block the payment notice on analytics */ }
}

/** Delegated click tracking for contact and directions links (no per-link wiring). */
function classifyLink(anchor: HTMLAnchorElement): string | null {
  const href = anchor.getAttribute("href") || "";
  if (href.startsWith("tel:")) return "phone_click";
  if (href.startsWith("mailto:")) return "contact_click";
  if (/^https:\/\/(wa\.me|api\.whatsapp\.com)\//i.test(href)) return "whatsapp_click";
  if (/^https:\/\/(www\.)?google\.[a-z.]+\/maps/i.test(href)) return "directions_click";
  return null;
}

export function initAnalytics() {
  if (!analyticsConfigured) return;
  if (getAnalyticsConsent() === "granted") loadAnalytics();
  document.addEventListener("click", event => {
    const anchor = (event.target as Element | null)?.closest?.("a");
    if (!anchor) return;
    const name = classifyLink(anchor as HTMLAnchorElement);
    if (!name) return;
    const section = anchor.closest("section,footer,header")?.id || anchor.closest("section,footer,header")?.className.split(" ")[0] || "page";
    const params: Record<string, unknown> = { link_location: section, link_text: (anchor.textContent || anchor.getAttribute("aria-label") || "").trim().slice(0, 80) };
    // WhatsApp entry points say where the chat started (floating, product, basket, event, contact, bulk)
    // and which products it was about. Opening WhatsApp is an enquiry, never a purchase.
    if (name === "whatsapp_click") {
      const el = anchor as HTMLAnchorElement;
      params.wa_context = el.dataset.waContext || "other";
      if (el.dataset.waItem) params.wa_items = el.dataset.waItem.slice(0, 90);
      const attribution = readAttribution();
      if (attribution) { params.campaign_source = attribution.source; params.campaign_name = attribution.campaign; }
    }
    track(name, params);
  }, { capture: true });
}
