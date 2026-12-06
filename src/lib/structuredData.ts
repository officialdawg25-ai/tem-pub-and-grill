// Runtime JSON-LD enrichment for TEM Pub & Grill.
//
// The static entity graph (name, locality, logo, website) is written into
// index.html at build time. This module adds only facts the owner has
// published through the admin portal (business_settings, published products,
// official social links) and re-uses the same @id, so search engines merge
// both blocks into one business entity.
//
// Nothing is inferred: empty settings produce no properties, demo or unpriced
// products are excluded, and opening hours are published only when every entry
// can be parsed unambiguously. No ratings or reviews are ever emitted.
import type { Product } from "../data/demo";

const SITE_URL = (() => {
  const raw = String(import.meta.env.VITE_SITE_URL || "").trim();
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && !/(pages|workers)\.dev$/i.test(url.hostname) ? url.origin + "/" : "";
  } catch { return ""; }
})();
const ref = (fragment: string) => (SITE_URL ? SITE_URL + "#" + fragment : "#" + fragment);

const DAYS: Record<string, string> = {
  mon: "Monday", monday: "Monday", tue: "Tuesday", tues: "Tuesday", tuesday: "Tuesday",
  wed: "Wednesday", wednesday: "Wednesday", thu: "Thursday", thur: "Thursday", thurs: "Thursday", thursday: "Thursday",
  fri: "Friday", friday: "Friday", sat: "Saturday", saturday: "Saturday", sun: "Sunday", sunday: "Sunday",
};
const TIME = "([01]?\\d|2[0-3])[:h.]([0-5]\\d)";
const RANGE = new RegExp("^\\s*" + TIME + "\\s*(?:-|–|—|to)\\s*" + TIME + "\\s*$", "i");

/** Parse {"Monday":"08:00-22:00", "Sunday":"closed"}; return null if any entry is ambiguous. */
export function parseOpeningHours(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const entries = Object.entries(value as Record<string, unknown>);
  if (!entries.length) return null;
  const specs: Array<Record<string, string>> = [];
  for (const [key, raw] of entries) {
    const day = DAYS[key.trim().toLowerCase()];
    const text = typeof raw === "string" ? raw.trim() : "";
    if (!day || !text) return null;
    if (/^closed$/i.test(text)) continue;
    const match = RANGE.exec(text);
    if (!match) return null;
    const pad = (h: string, m: string) => h.padStart(2, "0") + ":" + m;
    specs.push({ "@type": "OpeningHoursSpecification", dayOfWeek: "https://schema.org/" + day, opens: pad(match[1], match[2]), closes: pad(match[3], match[4]) });
  }
  return specs.length ? specs : null;
}

const text = (value: unknown) => (typeof value === "string" || typeof value === "number" ? String(value).trim() : "");
const absoluteHttp = (value: string) => { try { const url = new URL(value); return url.protocol === "https:" ? url.toString() : ""; } catch { return ""; } };

type Settings = { phone?: unknown; email?: unknown; address?: unknown; opening_hours?: unknown; whatsapp_number?: unknown } | null;

export function buildRuntimeStructuredData(settings: Settings, products: Product[], socialUrls: string[]) {
  const business: Record<string, unknown> = { "@type": ["Restaurant", "BarOrPub"], "@id": ref("business"), name: "TEM Pub & Grill" };
  const phone = text(settings?.phone);
  if (phone.replace(/\D/g, "").length >= 9) business.telephone = phone;
  const email = text(settings?.email);
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) business.email = email;
  const address = settings?.address;
  if (typeof address === "string" && address.trim()) {
    business.address = { "@type": "PostalAddress", streetAddress: address.trim(), addressLocality: "Mapale Village", addressRegion: "Limpopo", addressCountry: "ZA" };
  }
  const hours = parseOpeningHours(settings?.opening_hours);
  if (hours) business.openingHoursSpecification = hours;
  const sameAs = socialUrls.map(absoluteHttp).filter(url => url && !/wa\.me/i.test(url));
  if (sameAs.length) business.sameAs = sameAs;

  // Only owner-published, non-demo products with a confirmed price.
  const priced = products.filter(product => !product.is_demo && product.price > 0);
  const section = (name: string, id: string, items: Product[]) => items.length ? {
    "@type": "MenuSection", "@id": ref("menu-" + id), name,
    hasMenuItem: items.map(product => {
      const image = absoluteHttp(product.image);
      return {
        "@type": "MenuItem", name: product.name,
        ...(product.description ? { description: product.description } : {}),
        ...(image ? { image } : {}),
        offers: { "@type": "Offer", price: product.price.toFixed(2), priceCurrency: "ZAR" },
      };
    }),
  } : null;
  const sections = [
    section("Kitchen & Grill", "kitchen-grill", priced.filter(product => product.category === "kitchen" || product.category === "braai")),
    section("The Bakery", "bakery", priced.filter(product => product.category === "bakery")),
  ].filter(Boolean);
  const graph: Array<Record<string, unknown>> = [business];
  if (sections.length) {
    business.hasMenu = { "@id": ref("menu") };
    graph.push({ "@type": "Menu", "@id": ref("menu"), name: "TEM Pub & Grill menu", inLanguage: "en-ZA", hasMenuSection: sections });
  }
  return { "@context": "https://schema.org", "@graph": graph };
}

export function applyRuntimeStructuredData(data: object) {
  const id = "tem-ld-runtime";
  let script = document.getElementById(id) as HTMLScriptElement | null;
  if (!script) {
    script = document.createElement("script");
    script.type = "application/ld+json";
    script.id = id;
    document.head.appendChild(script);
  }
  const json = JSON.stringify(data);
  if (script.textContent !== json) script.textContent = json;
}
