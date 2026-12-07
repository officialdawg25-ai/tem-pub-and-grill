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

// The owner/manager portal and the staff portal keep separate saved sessions, so an
// owner and a staff member (or one person in two roles) can stay signed in to both
// at once in the same browser without one sign-in replacing or signing out the other.
export type PortalSession = "admin" | "staff";
function detectPortalSession(): PortalSession {
  if (typeof window === "undefined") return "admin";
  const path = window.location.pathname;
  const query = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  if (path.startsWith("/staff") || query.get("portal") === "staff" || hash.get("portal") === "staff") return "staff";
  if (!query.get("portal") && readAuthSetup()?.portal === "staff") return "staff";
  return "admin";
}
export const portalSession: PortalSession = detectPortalSession();
const projectRef = url ? (() => { try { return new URL(url).hostname.split(".")[0]; } catch { return "tem"; } })() : "tem";
const legacyStorageKey = "sb-" + projectRef + "-auth-token";
export function storageKeyFor(portal: PortalSession): string { return "tem-" + portal + "-auth-" + projectRef; }
const storageKey = storageKeyFor(portalSession);
// One-time move of a session saved before the split, so the owner is not signed out by this update.
try {
  if (typeof window !== "undefined" && portalSession === "admin" && !localStorage.getItem(storageKey)) {
    const legacy = localStorage.getItem(legacyStorageKey);
    if (legacy) localStorage.setItem(storageKey, legacy);
  }
  if (typeof window !== "undefined") localStorage.removeItem(legacyStorageKey);
} catch {}

// Hands the current session to the staff portal (used when a staff account arrives
// at the owner portal, e.g. from an invite) and clears it from this portal only.
export async function moveSessionToStaffPortal(): Promise<void> {
  if (!supabase || portalSession === "staff") return;
  const { data } = await supabase.auth.getSession();
  try {
    if (data.session) localStorage.setItem(storageKeyFor("staff"), JSON.stringify(data.session));
    localStorage.removeItem(storageKeyFor("admin"));
  } catch {}
}

export const supabase = hasSupabaseConfig
  ? createClient(url!, key!, {
      auth: {
        storageKey,
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      },
      global: { fetch: resilientFetch }
    })
  : null;
