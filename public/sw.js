/* TEM Pub & Grill media cache.
 *
 * Purpose: cut repeat downloads (egress) of images, scroll-sequence frames and
 * videos. It only ever handles GET requests for media:
 *   - same-origin /assets/* and /brand/*        (stale-while-revalidate)
 *   - Supabase Storage public objects            (cache-first: uploads use unique file names)
 * Pages, scripts, API calls, auth, orders, the owner/staff portals and anything
 * else are never intercepted, so ordering and portals behave exactly as before.
 *
 * Bump VERSION when files under /assets change in place, to drop old copies.
 */
const VERSION = "v2";
const CACHE = "tem-media-" + VERSION;
const MAX_ENTRIES = 450;
const MAX_VIDEO_BYTES = 40 * 1024 * 1024;
const MEDIA_EXT = /\.(?:webp|avif|png|jpe?g|gif|svg|ico|mp4|webm)$/i;
const VIDEO_EXT = /\.(?:mp4|webm)$/i;
const pendingFull = new Map();
const UA = (self.navigator && self.navigator.userAgent) || "";
const IS_WEBKIT = /AppleWebKit/i.test(UA) && !/Chrome|Chromium|CriOS|Edg|Android/i.test(UA) || /iPhone|iPad|iPod/i.test(UA);
// Videos we hold a complete copy of. Only these are answered from the cache; any
// other video request goes straight to the browser's own network stack, which
// handles byte ranges best (notably iPhone/iPad Safari).
const fullVideos = new Set();
const ready = caches.open(CACHE).then((cache) => cache.keys()).then((keys) => {
  keys.forEach((req) => { if (VIDEO_EXT.test(new URL(req.url).pathname)) fullVideos.add(req.url); });
}).catch(() => undefined);

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith("tem-media-") && k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

function classify(url) {
  if (url.origin === self.location.origin) {
    if ((url.pathname.startsWith("/assets/") || url.pathname.startsWith("/brand/")) && MEDIA_EXT.test(url.pathname)) return "local";
    return null;
  }
  if (/\.supabase\.co$/i.test(url.hostname) && /^\/storage\/v1\/(?:object|render\/image)\/public\//.test(url.pathname)) return "storage";
  return null;
}

function constrained() {
  const c = self.navigator && self.navigator.connection;
  return Boolean(c && (c.saveData || /(^|-)2g$/.test(c.effectiveType || "")));
}

async function trim(cache) {
  const keys = await cache.keys();
  if (keys.length <= MAX_ENTRIES) return;
  await Promise.all(keys.slice(0, keys.length - MAX_ENTRIES).map((k) => cache.delete(k)));
}

async function put(cache, key, response) {
  if (!response || !(response.ok || response.type === "opaque") || response.status === 206) return;
  await cache.put(key, response);
  await trim(cache);
}

// Video elements ask for byte ranges. Serve them from a cached full copy when we
// have one; otherwise pass straight to the network and quietly keep a full copy
// for next time (once per URL, small enough files, not on data-saver).
async function rangeResponse(cached, rangeHeader) {
  const blob = await cached.blob();
  const size = blob.size;
  const match = /bytes=(\d*)-(\d*)/.exec(rangeHeader || "");
  let start = match && match[1] ? Number(match[1]) : 0;
  let end = match && match[2] ? Number(match[2]) : size - 1;
  if (match && !match[1] && match[2]) { start = Math.max(0, size - Number(match[2])); end = size - 1; }
  end = Math.min(end, size - 1);
  if (start >= size || start > end) {
    return new Response(null, { status: 416, headers: { "Content-Range": "bytes */" + size } });
  }
  return new Response(blob.slice(start, end + 1), {
    status: 206,
    statusText: "Partial Content",
    headers: {
      "Content-Type": cached.headers.get("Content-Type") || "video/mp4",
      "Content-Length": String(end - start + 1),
      "Content-Range": "bytes " + start + "-" + end + "/" + size,
      "Accept-Ranges": "bytes"
    }
  });
}

function keepFullCopy(key) {
  if (pendingFull.has(key) || constrained()) return pendingFull.get(key);
  const job = (async () => {
    try {
      const head = await fetch(key, { method: "HEAD", mode: "cors", credentials: "omit" });
      const length = Number(head.headers.get("Content-Length") || 0);
      if (!head.ok || !length || length > MAX_VIDEO_BYTES) return;
      const full = await fetch(key, { mode: "cors", credentials: "omit" });
      if (full.status !== 200) return;
      const cache = await caches.open(CACHE);
      await put(cache, key, full);
      fullVideos.add(key);
    } catch (_) {
      /* Best effort only: the page already has the network copy. */
    } finally {
      pendingFull.delete(key);
    }
  })();
  pendingFull.set(key, job);
  return job;
}

async function handleVideo(event, key) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(key);
  const range = event.request.headers.get("Range");
  if (cached) return range ? rangeResponse(cached, range) : cached;
  fullVideos.delete(key);
  return fetch(event.request);
}

async function handleImage(event, key, kind) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(key);
  if (cached) {
    if (kind === "local") {
      // Refresh in the background; the HTTP cache/ETag keeps this cheap.
      event.waitUntil(fetch(event.request).then((r) => put(cache, key, r)).catch(() => undefined));
    }
    return cached;
  }
  // Storage allows CORS, so fetch a readable (non-opaque) copy that is cheap to store.
  const response = kind === "storage"
    ? await fetch(key, { mode: "cors", credentials: "omit" }).catch(() => fetch(event.request))
    : await fetch(event.request);
  event.waitUntil(put(cache, key, response.clone()).catch(() => undefined));
  return response;
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  let url;
  try { url = new URL(request.url); } catch (_) { return; }
  const kind = classify(url);
  if (!kind) return;
  const key = url.origin + url.pathname + url.search;
  const isVideo = VIDEO_EXT.test(url.pathname) || request.destination === "video" || request.headers.has("Range");
  if (isVideo) {
    // WebKit (iPhone/iPad and Safari) plays video most reliably without a service
    // worker in the middle, so leave its video requests entirely to the browser.
    if (IS_WEBKIT) return;
    if (!fullVideos.has(key)) {
      // Not cached yet: let the browser fetch it natively, and keep a full copy for next time.
      event.waitUntil(ready.then(() => keepFullCopy(key)));
      return;
    }
    event.respondWith(handleVideo(event, key).catch(() => fetch(request)));
    return;
  }
  event.respondWith(handleImage(event, key, kind).catch(() => fetch(request)));
});
