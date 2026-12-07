import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const hasSupabaseConfig = Boolean(url && key);

// Coalesce identical concurrent reads and retry only safe GET requests when the
// network or Supabase is temporarily overloaded. Writes are never replayed.
const inFlightReads = new Map<string, Promise<Response>>();
const nativeFetch = globalThis.fetch.bind(globalThis);

const resilientFetch: typeof fetch = async (input, init) => {
  const request = input instanceof Request ? input : new Request(input, init);
  if (request.method.toUpperCase() !== "GET") {
    return nativeFetch(input, init);
  }

  const requestHeaders = Array.from(request.headers.entries()).sort(([a], [b]) => a.localeCompare(b));
  const cacheKey = request.url + "|" + JSON.stringify(requestHeaders);
  const existing = inFlightReads.get(cacheKey);
  if (existing) return (await existing).clone();

  const pending = (async () => {
    let lastError: unknown;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const response = await nativeFetch(request.clone());
        if (attempt < 2 && (response.status === 429 || response.status >= 500)) {
          await response.body?.cancel();
          await new Promise(resolve => setTimeout(resolve, 250 * (2 ** attempt)));
          continue;
        }
        return response;
      } catch (error) {
        lastError = error;
        if (attempt === 2) throw error;
        await new Promise(resolve => setTimeout(resolve, 250 * (2 ** attempt)));
      }
    }
    throw lastError instanceof Error ? lastError : new Error("Supabase read failed");
  })();

  inFlightReads.set(cacheKey, pending);
  try {
    return (await pending).clone();
  } finally {
    inFlightReads.delete(cacheKey);
  }
};

// Supabase strips invite/recovery tokens from the address bar as soon as the client
// starts, which can be before the portal code has loaded. Remember that this visit
// came from an emailed link so the person is always asked to set a password, even
// when Supabase falls back to the Site URL and drops the /set-password redirect.
const AUTH_SETUP_KEY = "tem-auth-setup";
const SETUP_TYPES = ["invite", "recovery", "signup"];
export type AuthSetupMarker = { type: string; portal: "admin" | "staff" | null; at: number };
function captureAuthSetup(): void {
  if (typeof window === "undefined") return;
  try {
    const query = new URLSearchParams(window.location.search);
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const type = query.get("type") || hash.get("type") || "";
    if (!SETUP_TYPES.includes(type)) return;
    const hasToken = ["access_token", "token_hash", "code"].some(key => query.has(key) || hash.has(key));
    if (!hasToken) return;
    const portalHint = query.get("portal") || hash.get("portal");
    const portal = portalHint === "staff" ? "staff" : portalHint === "admin" ? "admin" : null;
    sessionStorage.setItem(AUTH_SETUP_KEY, JSON.stringify({ type, portal, at: Date.now() }));
  } catch {}
}
captureAuthSetup();
export function readAuthSetup(): AuthSetupMarker | null {
  try {
    const raw = sessionStorage.getItem(AUTH_SETUP_KEY);
    const marker = raw ? (JSON.parse(raw) as AuthSetupMarker) : null;
    if (!marker || Date.now() - marker.at > 30 * 60 * 1000) { sessionStorage.removeItem(AUTH_SETUP_KEY); return null; }
    return marker;
  } catch { return null; }
}
export function clearAuthSetup(): void { try { sessionStorage.removeItem(AUTH_SETUP_KEY); } catch {} }

export const supabase = hasSupabaseConfig
  ? createClient(url!, key!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      },
      global: { fetch: resilientFetch }
    })
  : null;
