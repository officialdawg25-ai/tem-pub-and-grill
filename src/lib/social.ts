// Social commerce helpers: WhatsApp links, product deep links and campaign attribution.
//
// * WhatsApp opens a chat with a prepared message; it never places, confirms or
//   pays for an order. Orders are only created through the existing checkout.
// * Attribution keeps only campaign labels from the landing URL (utm_*), never
//   ad click IDs or personal data, and expires after 30 days (POPIA).

const ATTRIBUTION_KEY = "tem-attribution-v1";
const ATTRIBUTION_TTL = 30 * 24 * 60 * 60 * 1000;

export type Attribution = { source: string; medium: string; campaign: string; content: string; landing: string; at: number };

function clean(value: string | null, max = 60): string {
  return String(value || "").toLowerCase().replace(/[^a-z0-9_.\- ]/g, "").trim().slice(0, max);
}

/** Records the campaign that brought this visit (last touch wins). Call once at start-up. */
export function captureAttribution(): void {
  if (typeof window === "undefined") return;
  try {
    const query = new URLSearchParams(window.location.search);
    const source = clean(query.get("utm_source"));
    if (!source) return;
    const attribution: Attribution = {
      source,
      medium: clean(query.get("utm_medium")),
      campaign: clean(query.get("utm_campaign")),
      content: clean(query.get("utm_content")),
      landing: query.get("product") ? "product:" + clean(query.get("product")) : window.location.hash.slice(1, 40) || "home",
      at: Date.now(),
    };
    window.localStorage.setItem(ATTRIBUTION_KEY, JSON.stringify(attribution));
  } catch { /* storage unavailable: attribution is optional */ }
}

export function readAttribution(): Attribution | null {
  try {
    const raw = window.localStorage.getItem(ATTRIBUTION_KEY);
    const value = raw ? (JSON.parse(raw) as Attribution) : null;
    if (!value || Date.now() - value.at > ATTRIBUTION_TTL) { window.localStorage.removeItem(ATTRIBUTION_KEY); return null; }
    return value;
  } catch { return null; }
}

/** Short, human-readable campaign reference for staff, e.g. "tiktok · wings-launch". */
export function campaignRef(): string {
  const a = readAttribution();
  if (!a) return "";
  return [a.source, a.campaign || a.content].filter(Boolean).join(" · ");
}

/** South African numbers: 076… → 2776…; international numbers are kept as typed. */
export function whatsappDigits(phone: string | null | undefined): string {
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.length === 10 && digits.startsWith("0")) return "27" + digits.slice(1);
  return digits;
}

export function whatsappHref(phone: string | null | undefined, text: string): string {
  const digits = whatsappDigits(phone);
  if (digits.length < 9) return "";
  return "https://wa.me/" + digits + (text ? "?text=" + encodeURIComponent(text) : "");
}

export function productUrl(slug: string | undefined): string {
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  return slug ? origin + "/?product=" + encodeURIComponent(slug) : origin + "/";
}

function withRef(lines: string[]): string {
  const ref = campaignRef();
  return [...lines, ...(ref ? ["", "Ref: " + ref] : [])].join("\n");
}

export function productEnquiryMessage(input: { name: string; slug?: string; quantity: number; price?: number; options?: string; money: (n: number) => string }): string {
  const priced = typeof input.price === "number" && input.price > 0;
  return withRef([
    "Hello TEM Pub & Grill. I'm interested in ordering " + input.name + ".",
    "",
    "Quantity: " + input.quantity + (input.options ? " (" + input.options + ")" : ""),
    ...(priced ? ["Website price: " + input.money(input.price!) + " each"] : []),
    "Product: " + productUrl(input.slug),
    "",
    "Please assist me with availability and ordering.",
  ]);
}

export type WhatsAppCartLine = { name: string; quantity: number; unit: number; priced: boolean; details?: string };

export function cartMessage(input: { lines: WhatsAppCartLine[]; subtotal: number; allPriced: boolean; collection: boolean; delivery: boolean; money: (n: number) => string }): string {
  const lines = input.lines.map(line => "• " + line.quantity + " × " + line.name + (line.details ? " (" + line.details + ")" : "") + " — " + (line.priced ? input.money(line.unit * line.quantity) : "price to confirm"));
  const fulfilment = input.collection && input.delivery ? "Collection or delivery: please advise" : input.collection ? "Collection at TEM" : input.delivery ? "Delivery: please confirm availability" : "Please advise how I can receive my order";
  return withRef([
    "Hello TEM Pub & Grill. I'd like to order the following from your website:",
    "",
    ...lines,
    "",
    (input.allPriced ? "Subtotal: " + input.money(input.subtotal) : "Subtotal: to be confirmed") + " (website prices)",
    fulfilment,
    "",
    "Please confirm availability, the total and how to pay. I understand this order is not placed until TEM confirms it.",
  ]);
}
