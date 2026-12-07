// Which website origins may call TEM's Edge Functions and receive PayFast returns.
//
// Always allowed: TEM's Cloudflare hosts (Pages previews, and the production Worker
// on any *.workers.dev account subdomain) and the tempubandgrill.co.za domain.
// Add any other live address without a code change through the Edge Function secret
// TEM_ALLOWED_ORIGINS (comma-separated, e.g. "https://tem-pub-and-grill.example.workers.dev").
// The older single-value TEM_ALLOWED_ORIGIN is still honoured.

const FIXED = new Set([
  "https://tem-pub-and-grill.pages.dev",
  "https://tem-pub-and-grill-preview.pages.dev",
  "https://tempubandgrill.co.za",
  "https://www.tempubandgrill.co.za",
]);

function configured(): string[] {
  const raw = [Deno.env.get("TEM_ALLOWED_ORIGINS") || "", Deno.env.get("TEM_ALLOWED_ORIGIN") || "", Deno.env.get("TEM_SITE_URL") || ""].join(",");
  return raw.split(",").map((value) => value.trim()).filter(Boolean).flatMap((value) => {
    try { const u = new URL(value); return u.protocol === "https:" ? [u.origin] : []; } catch { return []; }
  });
}

export function isAllowedOrigin(origin: string): boolean {
  if (!origin) return false;
  let url: URL;
  try { url = new URL(origin); } catch { return false; }
  if (url.protocol !== "https:" || url.origin !== origin.replace(/\/$/, "")) return false;
  const host = url.hostname.toLowerCase();
  if (FIXED.has(url.origin)) return true;
  if (host.endsWith(".tem-pub-and-grill-preview.pages.dev") || host.endsWith(".tem-pub-and-grill.pages.dev")) return true;
  // The production Worker, its preview versions and branch aliases on workers.dev.
  if (/^([a-z0-9-]+-)?tem-pub-and-grill\.[a-z0-9-]+\.workers\.dev$/.test(host)) return true;
  return configured().includes(url.origin);
}

/** CORS headers echoing the caller's origin only when it is allowed. */
export function corsFor(req: Request, methods = "POST, OPTIONS"): Record<string, string> {
  const origin = req.headers.get("Origin") || "";
  return {
    "Access-Control-Allow-Origin": isAllowedOrigin(origin) ? origin : "https://tem-pub-and-grill.pages.dev",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": methods,
    "Vary": "Origin",
    "Content-Type": "application/json",
  };
}
