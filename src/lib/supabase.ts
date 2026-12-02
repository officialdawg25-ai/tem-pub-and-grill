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

  const authorization = request.headers.get("authorization") || "";
  const cacheKey = request.url + "|" + authorization;
  const existing = inFlightReads.get(cacheKey);
  if (existing) return (await existing).clone();

  const pending = (async () => {
    let lastError: unknown;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const response = await nativeFetch(request.clone());
        if (attempt < 2 && (response.status === 429 || response.status >= 500)) {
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
