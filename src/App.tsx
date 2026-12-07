import { Fragment, lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ArrowRight, ArrowUpRight, Menu, Minus, Plus, Sparkles, X } from "lucide-react";
import { hasSupabaseConfig, supabase, readAuthSetup } from "./lib/supabase";
import { demoProducts, type Product } from "./data/demo";
import CheckoutForm from "./components/CheckoutForm";
import ProductOptionsDialog from "./components/ProductOptionsDialog";
import OrderTracker from "./components/OrderTracker";
import { loadSavedOrders, optionExtra, optionSummary, parseOptionGroups, type OptionSelection, type SavedOrder } from "./lib/orders";
import DemoCheckoutForm from "./components/DemoCheckoutForm";
import AnalyticsConsent, { CookiePreferencesLink } from "./components/AnalyticsConsent";
import { track, trackPurchaseOnce } from "./lib/analytics";
import { applyRuntimeStructuredData, buildRuntimeStructuredData } from "./lib/structuredData";
import ProductDetailDialog, { WhatsAppGlyph } from "./components/ProductDetailDialog";
import { cartMessage, productEnquiryMessage, productUrl, whatsappHref } from "./lib/social";

// The owner/staff portal is only needed on private routes: keep it out of the
// public visitor's JavaScript bundle.
// After a new deploy, a page opened earlier can ask for a portal file name that no
// longer exists ("Failed to fetch dynamically imported module"). Retry once, then
// reload the page a single time so the browser picks up the current build.
const RELOAD_FLAG = "tem-chunk-reload";
function importWithRecovery<T>(load: () => Promise<T>): Promise<T> {
  return load()
    .catch(() => new Promise<T>((resolve, reject) => setTimeout(() => load().then(resolve, reject), 600)))
    .then((module) => { try { sessionStorage.removeItem(RELOAD_FLAG); } catch { /* storage blocked */ } return module; })
    .catch((error) => {
      let reloaded = false;
      try { reloaded = Date.now() - Number(sessionStorage.getItem(RELOAD_FLAG) || 0) < 30000; sessionStorage.setItem(RELOAD_FLAG, String(Date.now())); } catch { /* storage blocked */ }
      if (!reloaded) { window.location.reload(); return new Promise<T>(() => {}); }
      throw error;
    });
}
const ManagementPortal = lazy(() => importWithRecovery(() => import("./components/ManagementPortal")));
function OwnerStaffPortal() {
  useEffect(() => {
    // Private application routes must never be indexed (also enforced with an
    // X-Robots-Tag header in public/_headers).
    let robots = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    if (!robots) { robots = document.createElement("meta"); robots.name = "robots"; document.head.appendChild(robots); }
    robots.content = "noindex, nofollow";
    document.querySelector('link[rel="canonical"]')?.remove();
    document.title = "TEM Owner & Staff Portal";
  }, []);
  return <Suspense fallback={<main className="tem-portal-loading" role="status">Opening the TEM portal…</main>}><ManagementPortal /></Suspense>;
}

// Defer non-critical work until the page has loaded so it does not compete
// with the first paint (with a ceiling so it always starts).
function afterPageLoad(callback: () => void, ceilingMs = 4000) {
  let done = false;
  const run = () => { if (done) return; done = true; window.removeEventListener("load", onLoad); clearTimeout(ceiling); callback(); };
  const onLoad = () => setTimeout(run, 150);
  const ceiling = setTimeout(run, ceilingMs);
  if (document.readyState === "complete") setTimeout(run, 0);
  else window.addEventListener("load", onLoad, { once: true });
  return () => { done = true; window.removeEventListener("load", onLoad); clearTimeout(ceiling); };
}

type CartLine = { key: string; product: Product; quantity: number; options?: OptionSelection; note?: string };
const cartKey = (productId: string, options?: OptionSelection, note?: string) => productId + (options && Object.keys(options).length ? "|" + JSON.stringify(options) : "") + (note ? "|" + note : "");
const lineUnitPrice = (line: CartLine) => line.product.price + optionExtra(line.product.options, line.options);

function PlasticCarrierBagIcon({ size = 18 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M6.8 8V5.8C6.8 4.25 8.05 3 9.6 3C11.15 3 12.4 4.25 12.4 5.8V8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M11.6 8V5.8C11.6 4.25 12.85 3 14.4 3C15.95 3 17.2 4.25 17.2 5.8V8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M4.4 8H19.6L18.35 21H5.65L4.4 8Z" fill="currentColor" />
      <path d="M4.8 8H19.2" stroke="currentColor" strokeWidth="1.1" />
      <path d="M7.2 10.2L7.8 18.6" stroke="white" strokeOpacity=".2" strokeWidth=".8" strokeLinecap="round" />
      <path d="M16.8 10.2L16.2 18.6" stroke="white" strokeOpacity=".16" strokeWidth=".8" strokeLinecap="round" />
    </svg>
  );
}
type PublicSiteCache = {
  savedAt:number;
  products:Product[];
  settings:any;
  siteContent:Record<string,{content:string;media_url:string|null;media_alt:string|null}>;
  siteSections:Record<string,boolean>;
  publicEvents:any[];
  publicPromotions:any[];
  publicGallery:any[];
};
const PUBLIC_SITE_CACHE_KEY="tem-public-site-cache-v2";
const PUBLIC_SITE_CACHE_TTL=5*60*1000;
function readPublicSiteCache():PublicSiteCache|null {
  try {
    const raw=window.localStorage.getItem(PUBLIC_SITE_CACHE_KEY);
    if(!raw)return null;
    const value=JSON.parse(raw) as PublicSiteCache;
    if(!value||typeof value.savedAt!=="number"||!Array.isArray(value.products))return null;
    return value;
  } catch { return null; }
}
const initialPublicSiteCache=readPublicSiteCache();

const money = (value: number) => new Intl.NumberFormat("en-ZA", { style: "currency", currency: "ZAR", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
function displaySetting(value: unknown, fallback: string): string {
  if (typeof value === "string" || typeof value === "number") return String(value).trim() || fallback;
  if (Array.isArray(value)) {
    const items = value.map(item => displaySetting(item, "")).filter(Boolean);
    return items.join(" · ") || fallback;
  }
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .map(([key, item]) => {
        const formatted = displaySetting(item, "");
        return formatted ? `${key}: ${formatted}` : "";
      })
      .filter(Boolean);
    return entries.join(" · ") || fallback;
  }
  return fallback;
}

function isVideoMediaUrl(value:string|null|undefined):boolean {
  if (!value) return false;
  try { return /\.(mp4|webm|mov|m4v)$/i.test(new URL(value,window.location.origin).pathname); }
  catch { return /\.(mp4|webm|mov|m4v)(?:[?#].*)?$/i.test(value); }
}
// Background videos are the heaviest media on the page. They only start downloading
// when the section is about to scroll into view, pause off-screen, and are skipped
// entirely when the visitor has asked their browser to save data.
function prefersReducedData() {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  return Boolean(connection?.saveData || /(^|-)2g$/.test(connection?.effectiveType || ""));
}
function AmbientVideo({ src, poster, videoRef, onError }: { src: string; poster?: string; videoRef?: React.MutableRefObject<HTMLVideoElement | null>; onError?: (e: React.SyntheticEvent<HTMLVideoElement>) => void }) {
  const localRef = useRef<HTMLVideoElement | null>(null);
  const [near, setNear] = useState(false);
  const skip = useMemo(() => prefersReducedData(), []);
  useEffect(() => {
    const video = localRef.current;
    if (!video || skip) return;
    if (!("IntersectionObserver" in window)) { setNear(true); return; }
    const loader = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) { setNear(true); loader.disconnect(); } }, { rootMargin: "900px 0px" });
    const player = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) void video.play().catch(() => undefined); else video.pause(); });
    });
    loader.observe(video); player.observe(video);
    return () => { loader.disconnect(); player.disconnect(); };
  }, [skip]);
  // The source is attached late (when the video nears the screen). Some mobile
  // browsers ignore `autoplay` for a source added after load, so start it explicitly.
  useEffect(() => {
    const video = localRef.current;
    if (!video || !near || skip) return;
    video.muted = true; video.defaultMuted = true;
    const start = () => { const r = video.getBoundingClientRect(); if (r.bottom > 0 && r.top < window.innerHeight) void video.play().catch(() => undefined); };
    start();
    video.addEventListener("loadeddata", start);
    video.addEventListener("canplay", start);
    return () => { video.removeEventListener("loadeddata", start); video.removeEventListener("canplay", start); };
  }, [near, skip, src]);
  return <video ref={(el) => { localRef.current = el; if (videoRef) videoRef.current = el; }} src={near && !skip ? src : undefined} poster={poster} autoPlay muted loop playsInline preload={near ? "auto" : "none"} onError={onError}/>;
}

function SectionBackgroundMedia({url,alt}:{url:string|null|undefined;alt?:string|null}) {
  if (!url) return null;
  const isVideo = isVideoMediaUrl(url);
  return <div className="tem-section-background-media" aria-hidden="true">
    {isVideo ? <AmbientVideo src={url} onError={e=>{e.currentTarget.style.display="none";}} /> : <img src={url} alt={alt||""} loading="lazy" decoding="async" />}
  </div>;
}
function HeroBackgroundMedia({videoUrl,imageUrl}:{videoUrl?:string|null;imageUrl?:string|null}) {
  const source = videoUrl || imageUrl;
  const videoRef = useRef<HTMLVideoElement|null>(null);
  const isVideo = isVideoMediaUrl(source);
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !isVideo) return;
    const attemptPlayback = () => {
      video.muted = true;
      video.defaultMuted = true;
      const playback = video.play();
      if (playback && typeof playback.catch === "function") playback.catch(() => {
        // Autoplay is best-effort; retry when the browser makes the media playable/visible.
      });
    };
    attemptPlayback();
    video.addEventListener("canplay", attemptPlayback);
    video.addEventListener("loadeddata", attemptPlayback);
    document.addEventListener("visibilitychange", attemptPlayback);
    window.addEventListener("pageshow", attemptPlayback);
    return () => {
      video.removeEventListener("canplay", attemptPlayback);
      video.removeEventListener("loadeddata", attemptPlayback);
      document.removeEventListener("visibilitychange", attemptPlayback);
      window.removeEventListener("pageshow", attemptPlayback);
    };
  }, [source,isVideo]);
  if (!source) return null;
  return <div className="hero-uploaded-media" aria-hidden="true">
    {isVideo
      ? <AmbientVideo videoRef={videoRef} src={source} poster={videoUrl&&imageUrl&&!isVideoMediaUrl(imageUrl)?imageUrl:undefined} onError={e=>{e.currentTarget.style.display="none";}} />
      : <img src={source} alt="" loading="lazy" decoding="async" />}
  </div>;
}

function configuredSocialUrl(value: string | undefined, platform: "whatsapp" | "facebook" | "tiktok"): string {
  const raw = String(value || "").trim();
  if (!raw) return "";
  if (platform === "whatsapp" && /^[+\d\s().-]+$/.test(raw)) {
    return whatsappHref(raw, "");
  }
  try { const url = new URL(raw); return url.protocol === "https:" ? url.toString() : ""; }
  catch { return ""; }
}

function BrandSocialIcon({platform}:{platform:"whatsapp"|"facebook"|"tiktok"}) {
  const paths = {
    whatsapp: "M20.52 3.48A11.87 11.87 0 0 0 12.06 0C5.5 0 .16 5.34.16 11.9c0 2.1.55 4.15 1.6 5.95L0 24l6.3-1.65a11.9 11.9 0 0 0 5.75 1.47h.01c6.56 0 11.9-5.34 11.9-11.9 0-3.18-1.24-6.17-3.44-8.44ZM12.06 21.8a9.9 9.9 0 0 1-5.04-1.38l-.36-.21-3.74.98 1-3.65-.24-.38a9.86 9.86 0 0 1-1.52-5.26c0-5.46 4.44-9.9 9.9-9.9 2.65 0 5.14 1.03 7.01 2.9a9.84 9.84 0 0 1 2.9 7c0 5.46-4.44 9.9-9.9 9.9Zm5.43-7.41c-.3-.15-1.77-.87-2.04-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.47-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.14-.14.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.49s1.07 2.89 1.22 3.09c.15.2 2.1 3.2 5.08 4.49.71.31 1.27.5 1.7.64.72.23 1.37.2 1.89.12.58-.09 1.77-.72 2.02-1.42.25-.7.25-1.3.17-1.42-.07-.12-.27-.2-.57-.35Z",
    facebook: "M24 12.073C24 5.405 18.627 0 12 0S0 5.405 0 12.073c0 6.019 4.388 11.014 10.125 11.854v-8.385H7.078v-3.469h3.047V9.426c0-3.02 1.792-4.69 4.533-4.69 1.312 0 2.686.236 2.686.236v2.953h-1.513c-1.491 0-1.956.931-1.956 1.887v2.261h3.328l-.532 3.469h-2.796v8.385C19.612 23.087 24 18.092 24 12.073Z",
    tiktok: "M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.01 1.75 4.09 1.12 1.05 2.65 1.52 4.15 1.63v3.96c-1.4-.05-2.81-.34-4.07-.94-.55-.25-1.06-.57-1.55-.9-.01 2.77.01 5.54-.02 8.3-.07 1.34-.51 2.67-1.29 3.76-1.26 1.81-3.45 2.99-5.66 3.03-1.36.08-2.72-.29-3.87-1.01-1.9-1.2-3.2-3.37-3.25-5.62-.02-.5-.03-1 .02-1.49.2-2.13 1.49-4.13 3.37-5.16 1.07-.6 2.3-.89 3.52-.82.05 1.45.04 2.91.02 4.36-.97-.31-2.1-.22-2.94.37-.61.4-1.08 1.02-1.27 1.73-.16.39-.11.82-.1 1.24.23 1.57 1.74 2.88 3.34 2.74 1.07-.01 2.09-.64 2.64-1.55.18-.31.38-.63.39-1 .09-1.69.05-3.39.06-5.08.01-3.81-.01-7.62.02-11.43Z"
  } as const;
  return <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d={paths[platform]} fill="currentColor"/></svg>;
}


type ScrollSequenceProps = {
  basePath: string;
  frameCount?: number;
  label: string;
  scrub?: number;
  /** Fraction of the trigger's scroll distance over which the frames play (1 = all of it). */
  endFraction?: number;
  /**
   * Progressive playback: start as soon as the first frames arrive and always draw the
   * nearest decoded frame, instead of waiting for the whole sequence. Used where the
   * sequence must keep working on slow or unreliable connections.
   */
  progressive?: boolean;
};
type DecodedSequenceFrame = ImageBitmap | HTMLImageElement;
type SequenceFrameDetail = { frame: number; target: number; last: number };

/** Load order: first, last, then repeated bisection, so coarse coverage of the whole
 *  sequence exists early and gets refined as more frames arrive. */
function sequenceLoadOrder(frameCount: number): number[] {
  const order: number[] = [];
  const seen = new Set<number>();
  const push = (index: number) => { if (index >= 0 && index < frameCount && !seen.has(index)) { seen.add(index); order.push(index); } };
  push(0); push(frameCount - 1);
  for (let divisions = 2; divisions <= frameCount * 2 && order.length < frameCount; divisions *= 2) {
    for (let k = 1; k < divisions; k += 2) push(Math.round(k * (frameCount - 1) / divisions));
  }
  for (let index = 0; index < frameCount; index++) push(index);
  return order;
}

// A heading that lights up like a failing bulb as it scrolls into view: every letter
// starts dark, some glitch on early and drop out again, and the last few stutter.
function hashNoise(a: number, b: number) {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return x - Math.floor(x);
}
function FlickerHeading({ text }: { text: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  const words = useMemo(() => text.split(" "), [text]);
  useEffect(() => {
    const heading = ref.current;
    if (!heading) return;
    const spans = Array.from(heading.querySelectorAll<HTMLElement>(".tem-flicker-char"));
    const letters = spans.map((span, i) => ({
      span,
      blank: !span.textContent?.trim(),
      ignite: .18 + hashNoise(i, 1) * .62,
      stray: hashNoise(i, 2) < .28,
      weak: hashNoise(i, 3) < .14,
      state: ""
    }));
    letters.forEach((l) => l.span.classList.toggle("is-weak", l.weak && !l.blank));
    const paint = (p: number) => {
      const tick = Math.floor(p * 90);
      letters.forEach((l, i) => {
        if (l.blank) return;
        let state = "";
        if (p >= .97 || p >= l.ignite + (l.weak ? .12 : 0)) state = "is-on";
        else if (p >= l.ignite) state = l.weak && hashNoise(tick, i + 40) < .45 ? "" : "is-on";
        else if (p >= l.ignite - .22) {
          const n = hashNoise(tick, i);
          state = n > .62 ? "is-on" : n > .5 ? "is-dim" : "";
        } else if (l.stray && p > .04) {
          const n = hashNoise(Math.floor(p * 24), i + 90);
          state = n > .72 ? "is-on" : n > .6 ? "is-dim" : "";
        }
        if (state !== l.state) {
          l.span.classList.remove("is-on", "is-dim");
          if (state) l.span.classList.add(state);
          l.state = state;
        }
      });
      heading.classList.toggle("is-lit", p >= .97);
    };
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { paint(1); return; }
    gsap.registerPlugin(ScrollTrigger);
    paint(0);
    const trigger = ScrollTrigger.create({
      trigger: heading, start: "top 92%", end: "top 38%",
      onUpdate: (self) => paint(self.progress),
      onRefresh: (self) => paint(self.progress)
    });
    return () => trigger.kill();
  }, [words]);
  // Letters are grouped per word so a line can only break between words.
  return <h2 ref={ref} className="tem-flicker" aria-label={text}>{words.map((word, w) => <Fragment key={w}><span className="tem-flicker-word" aria-hidden="true">{Array.from(word).map((c, i) => <span key={i} className="tem-flicker-char">{c}</span>)}</span>{w < words.length - 1 ? " " : ""}</Fragment>)}</h2>;
}

function ScrollSequence({ basePath, frameCount = 46, label, scrub = 0.35, endFraction = 1, progressive = false }: ScrollSequenceProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current, host = hostRef.current;
    if (!canvas || !host) return;
    const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
    if (!ctx) return;

    // Keep the complete decoded sequence available once loaded.
    const frames: Array<DecodedSequenceFrame | null> = Array(frameCount).fill(null);
    let targetFrame = 0;
    let drawnFrame = -1;
    let active = false;
    let allFramesReady = false;
    let disposed = false;
    let raf = 0;
    const lastIndex = frameCount - 1;

    const frameSize = (image: DecodedSequenceFrame) => {
      if (image instanceof HTMLImageElement) {
        return { width: image.naturalWidth, height: image.naturalHeight };
      }
      return { width: image.width, height: image.height };
    };

    const drawCover = (image: DecodedSequenceFrame) => {
      const { width: imageWidth, height: imageHeight } = frameSize(image);
      if (!imageWidth || !imageHeight) return false;
      const scale = Math.max(canvas.width / imageWidth, canvas.height / imageHeight);
      const width = imageWidth * scale, height = imageHeight * scale;
      ctx.globalAlpha = 1;
      ctx.drawImage(image, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
      return true;
    };

    const canPlay = () => allFramesReady || (progressive && frames.some(Boolean));

    // In strict mode only the exact frame is drawn. In progressive mode the nearest
    // decoded frame stands in until the exact one arrives (it is redrawn on arrival).
    const pickFrame = (index: number) => {
      if (frames[index] || !progressive) return frames[index] ? index : -1;
      for (let offset = 1; offset < frameCount; offset++) {
        if (frames[index - offset]) return index - offset;
        if (frames[index + offset]) return index + offset;
      }
      return -1;
    };

    const draw = (force = false) => {
      if (!active || !canPlay() || disposed || raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        if (!active || !canPlay() || disposed) return;
        const index = pickFrame(targetFrame);
        if (index < 0) return;
        if (index === drawnFrame && !force) return;
        const image = frames[index];
        if (!image || !drawCover(image)) return;
        drawnFrame = index;
        host.dataset.sequenceFrame = String(index);
        host.dispatchEvent(new CustomEvent<SequenceFrameDetail>("tem-sequence-frame", { detail: { frame: index, target: targetFrame, last: lastIndex } }));
      });
    };

    const updateFrame = (value: number) => {
      targetFrame = Math.max(0, Math.min(lastIndex, Math.round(value)));
      draw();
    };

    const resize = () => {
      const rect = host.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
      ctx.fillStyle = "#171411";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      draw(true);
    };

    const reveal = () => {
      if (active && canPlay()) {
        host.classList.add("is-active");
        draw(true);
      }
    };

    const activate = () => {
      if (disposed) return;
      active = true;
      reveal();
    };

    const deactivateBeforeStart = () => {
      active = false;
      host.classList.remove("is-active");
    };

    const wait = (ms: number) => new Promise<void>(resolve => window.setTimeout(resolve, ms));
    const waitUntilOnline = () => navigator.onLine === false
      ? new Promise<void>(resolve => window.addEventListener("online", () => resolve(), { once: true }))
      : Promise.resolve();

    const decodeFrame = async (index: number) => {
      const image = new Image();
      image.decoding = "async";
      // Frames are needed only after the visitor scrolls past the hero; do not
      // let frame requests compete with the hero/LCP resources.
      image.fetchPriority = index === 0 || index === lastIndex ? "auto" : "low";
      image.src = basePath + "/frame-" + String(index + 1).padStart(4, "0") + ".webp";
      await image.decode();
      if (!image.naturalWidth || !image.naturalHeight) {
        throw new Error("Frame " + (index + 1) + " decoded without valid dimensions.");
      }

      // Keep mobile memory bounded while retaining every decoded frame.
      const maxEdge = Math.min(1440, Math.max(960, Math.ceil(Math.max(window.innerWidth, window.innerHeight) * 1.25)));
      const scale = Math.min(1, maxEdge / Math.max(image.naturalWidth, image.naturalHeight));
      if (scale < 1 && typeof createImageBitmap === "function") {
        const bitmap = await createImageBitmap(image, {
          resizeWidth: Math.max(1, Math.round(image.naturalWidth * scale)),
          resizeHeight: Math.max(1, Math.round(image.naturalHeight * scale)),
          resizeQuality: "high"
        });
        image.src = "";
        return bitmap;
      }
      return image;
    };

    // Weak or flaky connections: retry each frame with exponential backoff, and
    // pause while the browser reports it is offline.
    const loadFrame = async (index: number) => {
      const attempts = 5;
      for (let attempt = 0; attempt < attempts && !disposed; attempt++) {
        try {
          await waitUntilOnline();
          const frame = await decodeFrame(index);
          if (disposed) { if (frame instanceof ImageBitmap) frame.close(); return false; }
          frames[index] = frame;
          if (index === lastIndex) host.dataset.lastFrameReady = "true";
          return true;
        } catch (error) {
          if (attempt === attempts - 1) console.error("[TEM sequence] Frame " + (index + 1) + " failed after " + attempts + " attempts", error);
          else await wait(600 * 2 ** attempt);
        }
      }
      return false;
    };

    const preloadAllFrames = async () => {
      const order = sequenceLoadOrder(frameCount);
      let next = 0;
      // Fewer parallel requests on constrained connections so each frame finishes sooner.
      const connection = (navigator as Navigator & { connection?: { effectiveType?: string; saveData?: boolean } }).connection;
      const constrained = Boolean(connection?.saveData) || /(^|-)2g|3g/.test(connection?.effectiveType ?? "");
      const workerCount = Math.min(constrained ? 2 : 4, frameCount);
      const workers = Array.from({ length: workerCount }, async () => {
        while (!disposed) {
          const position = next++;
          if (position >= order.length) return;
          const index = order[position];
          const loaded = await loadFrame(index);
          if (loaded && progressive) {
            reveal();
            // Redraw when the frame that is wanted (or a closer stand-in) arrives.
            if (index === targetFrame || Math.abs(index - targetFrame) < Math.abs(drawnFrame - targetFrame)) draw(true);
          }
        }
      });
      await Promise.all(workers);
      if (disposed) return;
      if (frames.some(frame => !frame)) {
        host.dataset.sequenceError = "true";
        host.dispatchEvent(new CustomEvent("tem-sequence-error"));
        console.error("[TEM sequence] Not all " + frameCount + " frames decoded" + (progressive ? "; playing with the frames available." : "; playback withheld."));
        if (!progressive) return;
      } else {
        allFramesReady = true;
        host.dataset.sequenceReady = "true";
      }
      reveal();
    };

    host.classList.remove("is-active");
    // Frames are the heaviest download after the hero. Start fetching only once the
    // scene is a few screens away, so a phone on a slow connection spends its first
    // seconds on what is actually on screen. Progressive mode draws the closest
    // frame that has arrived, so a fast scroller still sees the scene.
    const preloadScene = host.closest<HTMLElement>(".bakery-transition, #pub-transition") ?? host;
    let nearObserver: IntersectionObserver | null = null;
    const cancelDeferredPreload = afterPageLoad(() => {
      if (disposed) return;
      if (!("IntersectionObserver" in window)) { void preloadAllFrames(); return; }
      nearObserver = new IntersectionObserver((entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        nearObserver?.disconnect(); nearObserver = null;
        if (!disposed) void preloadAllFrames();
      }, { rootMargin: "300% 0px" });
      nearObserver.observe(preloadScene);
    });

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(host);
    resize();

    gsap.registerPlugin(ScrollTrigger);
    const progress = { frame: 0 };
    const trigger = host.closest<HTMLElement>(".bakery-transition, #pub-transition") ?? host;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const fraction = Math.min(1, Math.max(.1, endFraction));
    const tween = gsap.to(progress, {
      frame: lastIndex,
      ease: "none",
      scrollTrigger: {
        trigger,
        start: "top top",
        end: fraction >= 1 ? "bottom bottom" : () => "+=" + Math.max(1, (trigger.offsetHeight - window.innerHeight) * fraction),
        scrub,
        invalidateOnRefresh: true,
        fastScrollEnd: false,
        onEnter: () => {
          activate();
          if (reducedMotion) updateFrame(lastIndex);
        },
        onEnterBack: () => {
          activate();
          if (reducedMotion) updateFrame(lastIndex);
        },
        onLeaveBack: () => updateFrame(0)
      },
      onUpdate: () => updateFrame(progress.frame)
    });
    // Show the opening frame as soon as the scene scrolls into view (instead of an empty
    // box); playback itself only starts once the stage is pinned at the top of the screen.
    const visibility = ScrollTrigger.create({
      trigger,
      start: "top bottom",
      end: "bottom top",
      onEnter: activate,
      onEnterBack: activate,
      onLeaveBack: deactivateBeforeStart
    });

    return () => {
      disposed = true;
      active = false;
      cancelDeferredPreload();
      nearObserver?.disconnect();
      resizeObserver.disconnect();
      visibility.kill();
      tween.scrollTrigger?.kill();
      tween.kill();
      cancelAnimationFrame(raf);
      for (const frame of frames) {
        if (frame instanceof ImageBitmap) frame.close();
        else if (frame instanceof HTMLImageElement) frame.src = "";
      }
      frames.fill(null);
    };
  }, [basePath, frameCount, scrub, endFraction, progressive]);

  return <div ref={hostRef} className="tem-scroll-sequence" role="img" aria-label={label}><canvas ref={canvasRef}/></div>;
}
function PublicSite() {
  const [products, setProducts] = useState<Product[]>(initialPublicSiteCache?.products ?? (hasSupabaseConfig ? [] : demoProducts));
  const [cart, setCart] = useState<CartLine[]>(() => {
    try {
      const saved = window.localStorage.getItem("tem-cart-v1");
      const parsed = saved ? JSON.parse(saved) : [];
      return Array.isArray(parsed) ? parsed.filter((line: any) => line?.product?.id && Number.isInteger(line.quantity) && line.quantity > 0).map((line: any) => ({ ...line, key: typeof line.key === "string" ? line.key : cartKey(line.product.id, line.options, line.note) })) : [];
    } catch { return []; }
  });
  const [cartOpen, setCartOpen] = useState(false);
  const [optionsProduct, setOptionsProduct] = useState<Product | null>(null);
  const [savedOrders, setSavedOrders] = useState<SavedOrder[]>(() => loadSavedOrders());
  const [trackerOpen, setTrackerOpen] = useState(() => new URLSearchParams(window.location.search).get("payment") === "return" && loadSavedOrders().length > 0);
  const [demoCheckoutOpen, setDemoCheckoutOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuLoading, setMenuLoading] = useState(!initialPublicSiteCache);
  const [settings, setSettings] = useState<any>(initialPublicSiteCache?.settings ?? null);
  const [paymentNotice, setPaymentNotice] = useState("");
  const [activeGrillCategory, setActiveGrillCategory] = useState("all");
  const [siteContent, setSiteContent] = useState<Record<string, {content:string;media_url:string|null;media_alt:string|null}>>(initialPublicSiteCache?.siteContent ?? {});
  const [siteSections, setSiteSections] = useState<Record<string, boolean>>(initialPublicSiteCache?.siteSections ?? {});
  const [publicEvents, setPublicEvents] = useState<any[]>(initialPublicSiteCache?.publicEvents ?? []);
  const [publicPromotions, setPublicPromotions] = useState<any[]>(initialPublicSiteCache?.publicPromotions ?? []);
  const [publicGallery, setPublicGallery] = useState<any[]>(initialPublicSiteCache?.publicGallery ?? []);
  const sectionVisible = (key:string) => siteSections[key] !== false;
  const copy = (key:string, fallback:string) => siteContent[key]?.content || fallback;
  const media = (key:string, fallback:string) => siteContent[key]?.media_url || fallback;
  useEffect(() => {
    const title = siteContent["seo.title"]?.content;
    const description = siteContent["seo.description"]?.content;
    if (title) document.title = title;
    if (description) {
      let meta = document.querySelector('meta[name="description"]');
      if (!meta) { meta = document.createElement("meta"); meta.setAttribute("name","description"); document.head.appendChild(meta); }
      meta.setAttribute("content",description);
    }
  }, [siteContent]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const payment = params.get("payment");
    const paymentRef = params.get("ref");
    if (payment === "cancel") setPaymentNotice("Payment was cancelled. Your order has not been confirmed.");
    if (payment === "return" && paymentRef && supabase) {
      setPaymentNotice("Checking your PayFast payment confirmation…");
      void supabase.functions.invoke("payfast-status", { body: { payment_id: paymentRef } }).then(({ data, error }) => {
        if (error || !data?.status) setPaymentNotice("We have received you back from PayFast. Payment confirmation is still being checked; please do not place the order again yet.");
        else if (data.status === "paid") {
          setPaymentNotice("Payment confirmed. Your TEM order reference is " + data.order_number + ".");
          // Only a server-verified PayFast payment is reported as a purchase, once per order.
          if (data.order_number) trackPurchaseOnce(String(data.order_number));
        }
        else if (data.status === "failed" || data.status === "cancelled") setPaymentNotice("PayFast did not confirm this payment. Your order is not marked as paid.");
        else setPaymentNotice("Your payment is awaiting PayFast confirmation. Please allow a moment and refresh this page.");
      });
    }
  }, []);

  // Owner-published business facts and menu, merged into the static entity graph.
  useEffect(() => {
    const socials = (["facebook", "tiktok"] as const).map(platform => configuredSocialUrl(siteContent["social." + platform]?.content, platform)).filter(Boolean);
    applyRuntimeStructuredData(buildRuntimeStructuredData(settings, products, socials));
  }, [settings, products, siteContent]);

  // view_menu: once per menu section per page view.
  useEffect(() => {
    const sections = [["grill-menu", "kitchen_grill"], ["bakery-collection", "bakery"]] as const;
    const seen = new Set<string>();
    const observer = new IntersectionObserver(entries => entries.forEach(entry => {
      const match = sections.find(([id]) => id === entry.target.id);
      if (!entry.isIntersecting || !match || seen.has(match[1])) return;
      seen.add(match[1]);
      track("view_menu", { menu_section: match[1] });
    }), { threshold: 0.25 });
    sections.forEach(([id]) => { const element = document.getElementById(id); if (element) observer.observe(element); });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const hero = document.querySelector<HTMLElement>(".hero");
    const header = document.querySelector<HTMLElement>(".site-header");
    if (!hero || !header) return;
    const observer = new IntersectionObserver(([entry]) => header.classList.toggle("is-over-hero", entry.isIntersecting), { threshold: 0.08 });
    observer.observe(hero);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const header = document.querySelector<HTMLElement>(".site-header");
    if (!header) return;
    let previousY = window.scrollY;
    let lastDirectionChange = 0;
    const onScroll = () => {
      const currentY = Math.max(0, window.scrollY);
      const delta = currentY - previousY;
      if (currentY < 36) {
        header.classList.remove("is-scroll-down", "is-scroll-up");
      } else if (Math.abs(delta) > 3) {
        const now = performance.now();
        if (now - lastDirectionChange > 70) {
          header.classList.toggle("is-scroll-down", delta > 0);
          header.classList.toggle("is-scroll-up", delta < 0);
          lastDirectionChange = now;
        }
      }
      previousY = currentY;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const signature = document.querySelector<HTMLElement>(".tem-brand-signature");
    if (!signature) return;
    // Start the redraw only once the lettering itself is properly on screen, so the
    // animation is seen from the beginning rather than finishing off-screen.
    const art = signature.querySelector<SVGElement>(".tem-signature-art") ?? signature;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
        signature.classList.add("is-visible");
        observer.disconnect();
      }
    }, { threshold: [0, 0.6, 1] });
    observer.observe(art);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const section = document.querySelector<HTMLElement>("#find-tem");
    if (!section) return;
    const mediaLayer = section.querySelector<HTMLElement>(".tem-section-background-media");
    const mediaElement = mediaLayer?.querySelector<HTMLElement>("img,video");
    const copy = section.querySelector<HTMLElement>(".find-tem-premium-copy");
    const map = section.querySelector<HTMLElement>(".find-tem-map-panel");
    const directions = section.querySelector<HTMLElement>(".find-tem-directions-wrap");
    if (!copy) return;
    gsap.registerPlugin(ScrollTrigger);
    const context = gsap.context(() => {
      const motion = gsap.matchMedia();
      motion.add("(prefers-reduced-motion: no-preference)", () => {
        const copyItems = copy.querySelectorAll<HTMLElement>("h2,p,.find-tem-premium-details");
        gsap.set(copyItems, { autoAlpha: 0, y: 24 });
        if (mediaElement) gsap.set(mediaElement, { scale: 1.1 });
        if (map) gsap.set(map, { autoAlpha: 0, y: 28 });
        if (directions) gsap.set(directions, { autoAlpha: 0, y: 20 });
        const reveal = gsap.timeline({
          scrollTrigger: { trigger: section, start: "top 76%", once: true }
        });
        if (mediaElement) reveal.to(mediaElement, { scale: 1, duration: 2.2, ease: "power2.out" }, 0);
        reveal.to(copyItems, { autoAlpha: 1, y: 0, duration: .72, stagger: .1, ease: "power3.out" }, .12);
        if (map) reveal.to(map, { autoAlpha: 1, y: 0, duration: .85, ease: "power3.out" }, .48);
        if (directions) reveal.to(directions, { autoAlpha: 1, y: 0, duration: .6, ease: "power3.out" }, .8);
      });
      motion.add("(prefers-reduced-motion: reduce)", () => {
        gsap.set([copy, map, directions, mediaElement].filter(Boolean), { clearProps: "all" });
      });
    }, section);
    return () => context.revert();
  }, []);

  useEffect(() => {
    const track = document.querySelector<HTMLElement>(".hero-scroll-track");
    const hero = track?.querySelector<HTMLElement>(".hero");
    if (!track || !hero) return;
    gsap.registerPlugin(ScrollTrigger);
    let heroMotion: gsap.MatchMedia | undefined;
    const context = gsap.context(() => {
      const opening = hero.querySelector<HTMLElement>("[data-hero-opening]");
      const openingFilm = hero.querySelector<HTMLElement>("[data-hero-opening-film]");
      const openingVideo = openingFilm?.querySelector("video");
      const cola = hero.querySelector<HTMLElement>(".hero-product-cola");
      const bread = hero.querySelector<HTMLElement>(".hero-product-bread");
      const chipsFilm = hero.querySelector<HTMLVideoElement>(".hero-chips-film");
      const price = hero.querySelector<HTMLElement>("[data-hero-price]");
      const bgCola = hero.querySelector<HTMLElement>(".hero-scene-cola");
      const bgBread = hero.querySelector<HTMLElement>(".hero-scene-bread");
      const lines = gsap.utils.toArray<HTMLElement>("[data-story-line]");
      const trio = hero.querySelector<HTMLElement>("[data-hero-trio]");
      const trioShots = trio ? gsap.utils.toArray<HTMLElement>("img", trio) : [];
      if (!opening || !openingFilm || !cola || !bread || !chipsFilm || !price || !bgCola || !bgBread || lines.length < 3) return;

      const products = hero.querySelector<HTMLElement>(".hero-products");
      const copyBox = hero.querySelector<HTMLElement>(".hero-story-copy");
      if (!products || !copyBox || !trio || trioShots.length < 3) return;
      // Do not seek a video before metadata is available; some mobile browsers throw
      // InvalidStateError here and can interrupt the entire app's startup effects.
      const resetHeroVideo = () => {
        if (chipsFilm.readyState < 1) return;
        try { chipsFilm.currentTime = 0; } catch { /* Browser is not ready to seek yet. */ }
      };
      if (chipsFilm.readyState >= 1) resetHeroVideo();
      else chipsFilm.addEventListener("loadedmetadata", resetHeroVideo, { once: true });
      const refreshHeroOnMetadata = () => ScrollTrigger.refresh();
      chipsFilm.addEventListener("loadedmetadata", refreshHeroOnMetadata, { once: true });

      // Wide landscape screens (desktop, and phones in "desktop site" landscape) get a
      // side-by-side image row with the menu panel underneath. Portrait and mobile keep
      // the original stacked composition untouched.
      const wideLandscape = "(min-width: 801px) and (orientation: landscape)";
      const layout = () => {
        const stage = hero.clientHeight;
        const minTop = Math.max(96, stage * .11);
        const copyHeight = Math.max(...lines.map((line) => line.offsetHeight));
        const storyTop = copyBox.offsetTop + copyHeight + Math.max(40, stage * .065);
        const gap = Math.max(16, stage * .03);
        // Clear the "01 / TEM · KEEP SCROLLING" bar along the bottom of the stage.
        const bottomPad = Math.max(48, stage * .07);
        const panelHeight = price.offsetHeight;
        // Overlapping collage: the frame is wider than tall, like the mobile stack.
        const height = Math.max(140, Math.min(products.offsetWidth * .56, stage - storyTop - bottomPad, stage - minTop - gap - panelHeight - bottomPad));
        const group = height + gap + panelHeight;
        const endTop = minTop + Math.max(0, (stage - minTop - bottomPad - group) / 2);
        return { storyTop, endTop, height, panelTop: endTop + height + gap };
      };

      // The opening chips film only needs to run while it is on screen.
      if (openingVideo) {
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const playFilm = () => { if (!reduce) void openingVideo.play().catch(() => { /* autoplay is best-effort */ }); };
        if (reduce) { openingVideo.removeAttribute("autoplay"); openingVideo.pause(); }
        ScrollTrigger.create({
          trigger: track, start: "top top", end: "bottom bottom",
          onUpdate: (self) => { if (self.progress > .12) openingVideo.pause(); else playFilm(); },
          onLeaveBack: playFilm
        });
      }

      const motion = heroMotion = gsap.matchMedia();
      motion.add({ wide: wideLandscape, narrow: `not all and ${wideLandscape}`, calm: "(prefers-reduced-motion: reduce)" }, (media) => {
        const wide = Boolean(media.conditions?.wide);
        // Reduced motion: the plates start in their final pose, so scrolling only
        // crossfades them (no sliding, spinning or overshoot).
        const calm = Boolean(media.conditions?.calm);
        gsap.set([cola, bread, trio, chipsFilm, price, bgCola, bgBread, ...lines], { autoAlpha: 0 });
        gsap.set(trioShots, { autoAlpha: 0, scale: calm ? 1 : 1.06 });
        gsap.set(trioShots[0], { autoAlpha: 1, scale: 1 });
        if (calm) {
          gsap.set(cola, wide ? { x: 0, y: 0, scale: 1, rotate: -1.2 } : { x: 0, y: 0, scale: 1.12, rotate: -5 });
          gsap.set(bread, { x: 0, y: 0, scale: 1, rotate: wide ? 1.2 : 2 });
          gsap.set(trio, { x: 0, y: 0, scale: 1, rotate: wide ? -1.6 : -3 });
        } else if (wide) {
          gsap.set(cola, { x: 70, y: 0, scale: .94, rotate: 3 });
          gsap.set(bread, { x: -70, y: 0, scale: .94, rotate: -3 });
          gsap.set(trio, { x: 90, y: 30, scale: .9, rotate: 4 });
        } else {
          gsap.set(cola, { x: 80, y: 0, scale: .82, rotate: 8 });
          gsap.set(bread, { x: 360, y: 0, scale: .78, rotate: 14 });
          gsap.set(trio, { x: 160, y: 40, scale: .84, rotate: 8 });
        }
        gsap.set(lines, { y: calm ? 0 : 12 });

        const story = gsap.timeline({
          defaults: { ease: "power3.out" },
          scrollTrigger: {
            trigger: track, start: "top top", end: "bottom bottom",
            scrub: .55, invalidateOnRefresh: true
          }
        });
        if (wide) {
          // Images sit well below the story wording, then rise together and leave room
          // for the horizontal menu panel directly beneath them.
          story.fromTo(products, { top: () => layout().storyTop, height: () => layout().height }, { top: () => layout().storyTop, height: () => layout().height, duration: .01 }, 0)
            .fromTo(price, { top: () => layout().panelTop }, { top: () => layout().panelTop, duration: .01 }, 0);
        }
        story.to(opening, { autoAlpha: 0, y: calm ? 0 : -24, duration: .35 }, .3)
          .to(openingFilm, { autoAlpha: 0, duration: .4, ease: "none" }, .34)
          .to(bgCola, { autoAlpha: 1, duration: .55 }, 0.58)
          .to(cola, wide ? { autoAlpha: 1, x: 0, y: 0, scale: 1, rotate: -1.2, duration: .72 } : { autoAlpha: 1, x: 0, y: 0, scale: 1.12, rotate: -5, duration: .72 }, 0.6)
          .to(lines[0], { autoAlpha: 1, y: 0, duration: .3 }, 0.64)
          .to(lines[0], { autoAlpha: 0, y: calm ? 0 : -10, duration: .2 }, 1.18)
          .to(bgBread, { autoAlpha: 1, duration: .5 }, 1.22)
          .to(bread, wide ? { autoAlpha: 1, x: 0, y: 0, scale: 1, rotate: 1.2, duration: .78, ease: "back.out(1.2)" } : { autoAlpha: 1, x: 0, y: 0, scale: 1, rotate: 2, duration: .78, ease: "back.out(1.2)" }, 1.32)
          .to(lines[1], { autoAlpha: 1, y: 0, duration: .3 }, 1.26)
          .to(lines[1], { autoAlpha: 0, y: calm ? 0 : -10, duration: .2 }, 1.8)
          .to(chipsFilm, { autoAlpha: 1, duration: .65 }, 1.84)
          .to(chipsFilm, { currentTime: 7.8, duration: .72, ease: "none" }, 1.84)
          .to(lines[2], { autoAlpha: 1, y: 0, duration: .3 }, 1.86)
          // Third plate: wings, then beef slim steak, then wors, one after another.
          .to(trio, { autoAlpha: 1, x: 0, y: 0, scale: 1, rotate: wide ? -1.6 : -3, duration: .6, ease: "back.out(1.2)" }, 1.9)
          .to(trioShots[1], { autoAlpha: 1, scale: 1, duration: .32, ease: "power2.out" }, 2.36)
          .to(trioShots[0], { autoAlpha: 0, duration: .2, ease: "none" }, 2.5)
          .to(trioShots[2], { autoAlpha: 1, scale: 1, duration: .32, ease: "power2.out" }, 2.82)
          .to(trioShots[1], { autoAlpha: 0, duration: .2, ease: "none" }, 2.96)
          .to(lines[2], { autoAlpha: 0, y: calm ? 0 : -8, duration: .2 }, 3.22)
          // Wait for the final wording to finish fading before moving the artwork.
          .to(products, wide ? {
            top: () => layout().endTop,
            duration: .72,
            ease: "power2.inOut"
          } : {
            top: () => window.innerWidth <= 800 ? "24%" : "38%",
            duration: .72,
            ease: "power2.inOut"
          }, 3.42)
          // Only reveal the panel after the upward movement has finished.
          .to(price, { autoAlpha: 1, y: 0, duration: .55 }, 4.14);
      });
    }, hero);
    return () => { heroMotion?.revert(); context.revert(); };
  }, []);

  useEffect(() => {
    const section = document.querySelector<HTMLElement>("#pub-transition");
    const reveal = section?.querySelector<HTMLElement>(".pub-transition-reveal");
    const features = section?.querySelector<HTMLElement>(".pub-transition-features");
    const sequence = section?.querySelector<HTMLElement>(".tem-scroll-sequence");
    const caption = section?.querySelector<HTMLElement>(".pub-toast-caption");
    if (!section || !reveal || !features || !sequence) return;
    gsap.registerPlugin(ScrollTrigger);
    const context = gsap.context(() => {
      const motion = gsap.matchMedia();
      motion.add("(prefers-reduced-motion: no-preference)", () => {
        const cards = gsap.utils.toArray<HTMLElement>(".pub-feature", features);
        gsap.set(features, { autoAlpha: 1, y: 0 });
        gsap.set(reveal, { autoAlpha: 0, y: 30 });
        gsap.set(cards, { autoAlpha: 0, y: 46 });
        section.classList.remove("is-sequence-complete");
        const show = gsap.timeline({ paused: true });
        if (caption) show.to(caption, { autoAlpha: 0, duration: .3, ease: "power1.out" }, 0);
        show.to(reveal, { autoAlpha: 1, y: 0, duration: .6, ease: "power3.out" }, .1)
          .to(cards, { autoAlpha: 1, y: 0, duration: .7, stagger: .14, ease: "power3.out" }, .3);
        let shown = false;
        const setShown = (value: boolean) => {
          if (value === shown) return;
          shown = value;
          section.classList.toggle("is-sequence-complete", value);
          if (value) show.timeScale(1).play();
          else show.timeScale(1.8).reverse();
        };
        // Strict gate: the heading and the three cards appear only once the true final
        // frame of the cheers sequence has been drawn, and leave again if the visitor
        // scrolls back into the sequence.
        const onFrame = (event: Event) => {
          const { frame, last } = (event as CustomEvent<SequenceFrameDetail>).detail;
          setShown(frame === last);
        };
        sequence.addEventListener("tem-sequence-frame", onFrame);
        // Fallback only when the final frame can never be shown (it failed to load even
        // after retries): reveal at the point where the sequence would have finished.
        const fallback = ScrollTrigger.create({
          trigger: section, start: "top top", end: "bottom bottom",
          onUpdate: (self) => {
            if (sequence.dataset.sequenceError === "true" && sequence.dataset.lastFrameReady !== "true") setShown(self.progress >= .62);
          }
        });
        return () => {
          sequence.removeEventListener("tem-sequence-frame", onFrame);
          fallback.kill();
          show.kill();
        };
      });
      motion.add("(prefers-reduced-motion: reduce)", () => gsap.set([reveal, features, caption].filter(Boolean), { clearProps: "all" }));
    }, section);
    return () => context.revert();
  }, []);

  useEffect(() => {
    const track = document.querySelector<HTMLElement>("#bakery-story");
    if (!track) return;
    const scenes = gsap.utils.toArray<HTMLElement>("[data-bakery-scene]", track);
    if (!scenes.length) return;
    gsap.registerPlugin(ScrollTrigger);
    const context = gsap.context(() => {
      const motion = gsap.matchMedia();
      motion.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.set(scenes, { autoAlpha: 0, y: 34 });
        scenes.forEach((scene) => {
          const image = scene.querySelector<HTMLElement>(".bakery-scene-visual img");
          const copy = scene.querySelectorAll<HTMLElement>(".bakery-scene-kicker, .bakery-scene-number, h2, p, .bakery-product-detail, .bakery-add-button, .bakery-bulk-inline");
          if (image) gsap.set(image, { scale: 1.12 });
          gsap.set(copy, { autoAlpha: 0, y: 26 });
        });
        gsap.set(scenes[0], { autoAlpha: 1, y: 0 });
        const story = gsap.timeline({
          scrollTrigger: {
            trigger: track,
            start: "top top",
            end: "bottom bottom",
            scrub: 0.65,
            invalidateOnRefresh: true,
          },
        });
        scenes.forEach((scene, index) => {
          const image = scene.querySelector<HTMLElement>(".bakery-scene-visual img");
          const copy = scene.querySelectorAll<HTMLElement>(".bakery-scene-kicker, .bakery-scene-number, h2, p, .bakery-product-detail, .bakery-add-button, .bakery-bulk-inline");
          if (index > 0) {
            story.to(scene, { autoAlpha: 1, y: 0, duration: 0.42, ease: "power2.out" }, index);
          }
          story.to(copy, { autoAlpha: 1, y: 0, duration: 0.42, stagger: 0.075, ease: "power3.out" }, index + (index === 0 ? 0.02 : 0.08));
          if (image) story.to(image, { scale: 1, duration: 1.1, ease: "none" }, index);
          if (index < scenes.length - 1) {
            story.to(scene, { autoAlpha: 0, y: -22, duration: 0.38, ease: "power2.inOut" }, index + 0.72);
          }
        });
      });
      motion.add("(prefers-reduced-motion: reduce)", () => {
        gsap.set(scenes, { clearProps: "all" });
        scenes.forEach((scene) => gsap.set(scene.querySelectorAll("*"), { clearProps: "all" }));
      });
      ScrollTrigger.refresh();
    }, track);
    return () => context.revert();
  }, [products]);

  // Subtle horizontal parallax across the final footer columns.
  // The content remains in a side-by-side grid; only its horizontal depth shifts with scroll.
  useEffect(() => {
    const footer = document.querySelector<HTMLElement>(".tem-complete-footer");
    if (!footer) return;
    gsap.registerPlugin(ScrollTrigger);
    const context = gsap.context(() => {
      const motion = gsap.matchMedia();
      motion.add("(prefers-reduced-motion: no-preference)", () => {
        const columns = gsap.utils.toArray<HTMLElement>(
          ".tem-footer-brand, .tem-footer-column",
          footer
        );
        if (!columns.length) return;
        gsap.fromTo(
          columns,
          { x: (index) => [-4, 5, 4][index] ?? 0 },
          {
            x: 0,
            ease: "none",
            scrollTrigger: {
              trigger: footer,
              start: "top bottom",
              end: "bottom bottom",
              scrub: 0.7,
              invalidateOnRefresh: true,
            },
          }
        );
      });
      motion.add("(prefers-reduced-motion: reduce)", () => {
        gsap.set(footer.querySelectorAll(".tem-footer-brand, .tem-footer-column"), { clearProps: "all" });
      });
    }, footer);
    return () => context.revert();
  }, []);

  useEffect(() => {
    try { window.localStorage.setItem("tem-cart-v1", JSON.stringify(cart)); } catch { /* Storage may be unavailable; cart remains usable in memory. */ }
  }, [cart]);

  useEffect(() => {
    let active = true;
    let refreshTimer: ReturnType<typeof setTimeout>|undefined;
    async function loadMenu(force = false) {
      if (!supabase) { setMenuLoading(false); return; }
      const cached = readPublicSiteCache();
      if (!force && cached && Date.now()-cached.savedAt < PUBLIC_SITE_CACHE_TTL) {
        setMenuLoading(false);
        return;
      }
      const [menuResult, settingsResult, contentResult, sectionResult, eventsResult, promotionsResult, galleryResult] = await Promise.all([
        supabase.from("products").select("*,categories(slug)").eq("is_published", true).eq("is_available", true).order("sort_order"),
        supabase.from("business_settings").select("business_name,tagline,phone,whatsapp_number,email,address,opening_hours,orders_enabled,collection_enabled,delivery_enabled").eq("id", 1).maybeSingle(),
        supabase.from("site_content").select("content_key,content,media_url,media_alt").eq("is_published", true),
        supabase.from("site_sections").select("section_key,is_enabled"),
        supabase.from("events").select("id,title,description,image_url,starts_at,ends_at").eq("is_published",true).order("starts_at"),
        supabase.from("promotions").select("id,title,description,image_url,starts_at,ends_at").eq("is_published",true).order("starts_at"),
        supabase.from("gallery_items").select("id,title,image_url,category,alt_text,sort_order").eq("is_published",true).order("sort_order"),
      ]);
      if (!active) return;
      const mappedProducts = !menuResult.error && menuResult.data ? menuResult.data.map((row: any) => ({
        id: row.id, slug: row.slug || undefined, name: row.name, description: row.description || "",
        price: Number(row.price), portion_label: row.portion_label || "", category: ["bakery","kitchen","braai","tavern"].includes(row.categories?.slug) ? row.categories.slug : "kitchen",
        image: row.image_url || "", is_demo: Boolean(row.is_demo), options: parseOptionGroups(row.options),
        menuGroup: row.menu_group || (/pork/i.test(row.name) ? "pork" : /beef|steak/i.test(row.name) ? "beef" : /chicken/i.test(row.name) ? "chicken" : /wing/i.test(row.name) ? "wings" : /pap|fries|chips/i.test(row.name) ? "sides" : undefined),
      })) as Product[] : null;
      const nextSettings = !settingsResult.error ? settingsResult.data : undefined;
      const nextContent = !contentResult.error && contentResult.data ? Object.fromEntries(contentResult.data.map((row:any)=>[row.content_key,{content:row.content||"",media_url:row.media_url||null,media_alt:row.media_alt||null}])) : null;
      const nextSections = !sectionResult.error && sectionResult.data ? Object.fromEntries(sectionResult.data.map((row:any)=>[row.section_key,Boolean(row.is_enabled)])) : null;
      const nextEvents = !eventsResult.error ? eventsResult.data||[] : null;
      const nextPromotions = !promotionsResult.error ? promotionsResult.data||[] : null;
      const nextGallery = !galleryResult.error ? galleryResult.data||[] : null;
      if (mappedProducts) setProducts(mappedProducts);
      if (nextSettings !== undefined && nextSettings) setSettings(nextSettings);
      if (nextContent) setSiteContent(nextContent);
      if (nextSections) setSiteSections(nextSections);
      if (nextEvents) setPublicEvents(nextEvents);
      if (nextPromotions) setPublicPromotions(nextPromotions);
      if (nextGallery) setPublicGallery(nextGallery);
      const previous = readPublicSiteCache();
      const anySuccessfulRead = !menuResult.error || !settingsResult.error || !contentResult.error || !sectionResult.error || !eventsResult.error || !promotionsResult.error || !galleryResult.error;
      const snapshot:PublicSiteCache = {
        savedAt:anySuccessfulRead ? Date.now() : previous?.savedAt ?? 0,
        products:mappedProducts ?? previous?.products ?? [],
        settings:nextSettings !== undefined ? nextSettings : previous?.settings ?? null,
        siteContent:nextContent ?? previous?.siteContent ?? {},
        siteSections:nextSections ?? previous?.siteSections ?? {},
        publicEvents:nextEvents ?? previous?.publicEvents ?? [],
        publicPromotions:nextPromotions ?? previous?.publicPromotions ?? [],
        publicGallery:nextGallery ?? previous?.publicGallery ?? []
      };
      try { window.localStorage.setItem(PUBLIC_SITE_CACHE_KEY,JSON.stringify(snapshot)); } catch { /* Storage quota/private mode: keep the live site usable. */ }
      setMenuLoading(false);
    }
    void loadMenu();
    if (!supabase) return () => { active = false; };
    const client = supabase;
    const refresh = () => {
      if(refreshTimer)clearTimeout(refreshTimer);
      refreshTimer=setTimeout(()=>void loadMenu(true),350);
    };
    const channel = client.channel("tem-public-site-sync")
      .on("postgres_changes",{event:"*",schema:"public",table:"products"},refresh)
      .on("postgres_changes",{event:"*",schema:"public",table:"categories"},refresh)
      .on("postgres_changes",{event:"*",schema:"public",table:"business_settings"},refresh)
      .on("postgres_changes",{event:"*",schema:"public",table:"site_content"},refresh)
      .on("postgres_changes",{event:"*",schema:"public",table:"site_sections"},refresh)
      .on("postgres_changes",{event:"*",schema:"public",table:"events"},refresh)
      .on("postgres_changes",{event:"*",schema:"public",table:"promotions"},refresh)
      .on("postgres_changes",{event:"*",schema:"public",table:"gallery_items"},refresh)
      .subscribe();
    return () => { active = false; if(refreshTimer)clearTimeout(refreshTimer); void client.removeChannel(channel); };
  }, []);

  const bakeryProducts = useMemo(() => products.filter(product => product.category === "bakery" && !product.is_demo), [products]);
  // The cinematic story is intentionally capped at five featured products; the collection remains complete.
  const bakeryStoryProducts = useMemo(() => bakeryProducts.slice(0, 5), [bakeryProducts]);
  const grillProducts = useMemo(() => products.filter(product => !product.is_demo && (product.category === "kitchen" || product.category === "braai")), [products]);
  const visibleGrillProducts = grillProducts.filter(product => activeGrillCategory === "all" || (activeGrillCategory === "pork-beef" ? product.menuGroup === "pork" || product.menuGroup === "beef" : product.menuGroup === activeGrillCategory));
  const itemCount = cart.reduce((sum, line) => sum + line.quantity, 0);
  const subtotal = cart.reduce((sum, line) => sum + lineUnitPrice(line) * line.quantity, 0);
  const isPreviewBasket = cart.some(line => line.product.is_demo) || !settings?.orders_enabled || (!settings?.collection_enabled && !settings?.delivery_enabled);

  // Product deep links (/?product=<slug>) open the product straight from a social post.
  const [detailProduct, setDetailProduct] = useState<Product | null>(null);
  const deepLinkHandled = useRef(false);
  function openProduct(product: Product) {
    setDetailProduct(product);
    if (product.slug) {
      const url = new URL(window.location.href);
      url.searchParams.set("product", product.slug);
      window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    }
    if (!product.is_demo && product.price > 0) track("view_item", { currency: "ZAR", value: product.price, items: [{ item_id: product.id, item_name: product.name, item_category: product.category, price: product.price }] });
  }
  function closeProduct() {
    setDetailProduct(null);
    const url = new URL(window.location.href);
    if (url.searchParams.has("product")) { url.searchParams.delete("product"); window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash); }
  }
  useEffect(() => {
    if (deepLinkHandled.current || menuLoading) return;
    const slug = new URLSearchParams(window.location.search).get("product");
    if (!slug) { deepLinkHandled.current = true; return; }
    const match = products.find(product => product.slug === slug && !product.is_demo);
    if (!match) return;
    deepLinkHandled.current = true;
    const section = match.category === "bakery" ? document.getElementById("bakery-collection") || document.getElementById("bakery-story") : document.getElementById("grill-menu");
    section?.scrollIntoView({ behavior: "auto", block: "start" });
    openProduct(match);
  }, [products, menuLoading]);
  const whatsappNumberSet = Boolean(settings?.whatsapp_number && whatsappHref(settings.whatsapp_number, ""));
  const basketWhatsApp = whatsappNumberSet && cart.length > 0 ? whatsappHref(settings!.whatsapp_number, cartMessage({
    lines: cart.map(line => ({ name: line.product.name, quantity: line.quantity, unit: lineUnitPrice(line), priced: !line.product.is_demo && line.product.price > 0, details: [optionSummary(line.product.options, line.options), line.note ? "note: " + line.note : ""].filter(Boolean).join("; ") })),
    subtotal, allPriced: cart.every(line => !line.product.is_demo && line.product.price > 0),
    collection: Boolean(settings?.collection_enabled), delivery: Boolean(settings?.delivery_enabled), money,
  })) : "";

  function add(product: Product, quantity = 1, options?: OptionSelection, note?: string) {
    // Items with preferences (e.g. sauce / no sauce) ask first.
    if (product.options?.length && !options) { setOptionsProduct(product); return; }
    const unit = product.price + optionExtra(product.options, options);
    if (!product.is_demo && product.price > 0) {
      track("add_to_cart", { currency: "ZAR", value: Number((unit * quantity).toFixed(2)), items: [{ item_id: product.id, item_name: product.name, item_category: product.category, price: unit, quantity }] });
    }
    const key = cartKey(product.id, options, note);
    setCart(current => {
      const found = current.find(line => line.key === key);
      return found ? current.map(line => line.key === key ? { ...line, quantity: Math.min(30, line.quantity + quantity) } : line) : [...current, { key, product, quantity, options, note: note || undefined }];
    });
    setOptionsProduct(null);
    setCartOpen(true);
  }
  function changeQuantity(key: string, delta: number) {
    setCart(current => current.map(line => line.key === key ? { ...line, quantity: Math.min(30, line.quantity + delta) } : line).filter(line => line.quantity > 0));
  }

  if (window.location.pathname.startsWith("/admin") || window.location.pathname.startsWith("/staff") || window.location.pathname.startsWith("/manage")) return <OwnerStaffPortal />;

  return (
    <main className="site-shell">
      {paymentNotice && <div className="payment-return-notice" role="status">{paymentNotice}</div>}
      {optionsProduct && <ProductOptionsDialog product={optionsProduct} money={money} onClose={() => setOptionsProduct(null)} onAdd={(product, quantity, options, note) => add(product, quantity, options, note)}/>}
      {trackerOpen && savedOrders.length > 0 && <OrderTracker orders={savedOrders} onClose={() => { setTrackerOpen(false); setSavedOrders(loadSavedOrders()); }}/>}
      {savedOrders.length > 0 && !trackerOpen && !cartOpen && <button type="button" className="tem-track-chip" onClick={() => setTrackerOpen(true)}>Your order &amp; collection code</button>}
      <header className="site-header">
        <a className="wordmark" href="#" aria-label="TEM home">TEM<span className="wordmark-period">.</span><small>PUB & GRILL</small></a>
        <nav className={mobileOpen ? "main-nav is-open" : "main-nav"}>
          <a href="#grill-menu" onClick={() => setMobileOpen(false)}>{copy("nav.kitchen","Kitchen & Grill")}</a>
          <a href="#bakery-story" onClick={() => setMobileOpen(false)}>{copy("nav.bakery","The Bakery")}</a>
          <a href="#bakery-collection" onClick={() => setMobileOpen(false)}>{copy("nav.bakery_all","All bakery products")}</a>
          <a href="#tem-pub" onClick={() => setMobileOpen(false)}>{copy("nav.pub","TEM Pub")}</a>
          <a href="#find-tem" onClick={() => setMobileOpen(false)}>{copy("nav.location","Find TEM")}</a>
          <a href="#event-enquiries" onClick={() => setMobileOpen(false)}>{copy("nav.events","Events")}</a>
        </nav>
        <div className="header-actions">
          <button className="bag-button" onClick={() => setCartOpen(true)} aria-label="Open basket"><PlasticCarrierBagIcon size={17}/><span>Basket</span><b>{itemCount}</b></button>
          <button className="menu-toggle" onClick={() => setMobileOpen(!mobileOpen)} aria-label="Toggle quick access menu" aria-expanded={mobileOpen}>{mobileOpen ? <X/> : <Menu/>}</button>
        </div>
      </header>

      <div className="hero-scroll-track" style={{display:sectionVisible("hero")?"":"none"}}><section className="hero" aria-label="TEM Pub and Grill featured combination">
<div className="hero-image" style={siteContent["hero.background_image"]?.media_url&&!isVideoMediaUrl(siteContent["hero.background_image"].media_url)?{backgroundImage:`url("${siteContent["hero.background_image"].media_url}")`}:undefined}/><div className="hero-opening-film" data-hero-opening-film aria-hidden="true"><video muted loop autoPlay playsInline preload="auto" poster="/assets/tem-chips-poster.jpg"><source src="/assets/tem-chips-mobile.mp4" type="video/mp4" media="(max-width: 800px)"/><source src="/assets/tem-chips.mp4" type="video/mp4"/></video></div><div className="hero-scene hero-scene-cola"/><div className="hero-scene hero-scene-bread"/><video className="hero-chips-film" src={typeof window!=="undefined"&&window.matchMedia("(max-width: 800px)").matches?"/assets/tem-chips-mobile.mp4":"/assets/tem-chips.mp4"} muted playsInline preload="auto" aria-hidden="true"/><div className="hero-shade"/>
<div className="hero-opening" data-hero-opening><div className="hero-wordmark" aria-hidden="true"><span className="hero-wordmark-letters"><i>T</i><i>E</i><i>M</i><b>.</b></span><small>PUB &amp; GRILL</small></div><span className="hero-opening-kicker">{copy("hero.eyebrow","THE KITCHEN IS ON · TEM PUB & GRILL")}</span><h1><span className="tem-visually-hidden">TEM Pub &amp; Grill, Mapale Village: </span>{copy("hero.title","Made over fire.")}</h1><span className="hero-opening-line">{copy("hero.subline","STRAIGHT FROM THE GRILL. SERVED WITH CHARACTER.")}</span><span className="hero-scroll-cue">SCROLL TO DISCOVER <i>↓</i></span></div>
<div className="hero-story-copy"><p data-story-line="one">{copy("hero.story_pork","Pork & beef. / Fire-kissed favourites.").split(" / ")[0]}<br/><em>{copy("hero.story_pork","Pork & beef. / Fire-kissed favourites.").split(" / ")[1]}</em></p><p data-story-line="two">{copy("hero.story_chicken","Chicken from the grill. / Cooked for the craving.").split(" / ")[0]}<br/><em>{copy("hero.story_chicken","Chicken from the grill. / Cooked for the craving.").split(" / ")[1]}</em></p><p data-story-line="three">{copy("hero.story_wings","Wings, beef slim steak & wors. / Make it a proper TEM plate.").split(" / ")[0]}<br/><em>{copy("hero.story_wings","Wings, beef slim steak & wors. / Make it a proper TEM plate.").split(" / ")[1]}</em></p></div>
<div className="hero-products" aria-label="TEM grilled food"><img className="hero-product hero-product-cola" src={media("hero.image_pork","https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=1400&q=90")} alt="Charcoal-grilled beef and pork"/><img className="hero-product hero-product-bread" src={media("hero.image_chicken","https://images.unsplash.com/photo-1598103442097-8b74394b95c6?auto=format&fit=crop&w=1200&q=90")} alt="Golden flame-grilled chicken"/><div className="hero-product hero-product-trio" data-hero-trio><img data-trio="wings" src={media("hero.image_wings","https://images.unsplash.com/photo-1567620832903-9fc6debc209f?auto=format&fit=crop&w=1100&q=82")} alt="Grilled chicken wings" loading="lazy" decoding="async"/><img data-trio="steak" src={media("hero.image_steak","https://images.unsplash.com/photo-1558030006-450675393462?auto=format&fit=crop&w=1100&q=82")} alt="Sliced beef slim steak" loading="lazy" decoding="async"/><img data-trio="wors" src={media("hero.image_wors","https://images.unsplash.com/photo-1585325701165-351af916e581?auto=format&fit=crop&w=1100&q=82")} alt="Grilled wors" loading="lazy" decoding="async"/></div></div>
<div className="hero-price-reveal" data-hero-price><span className="hero-price-kicker">{copy("hero.menu_heading","TEM · KITCHEN & GRILL")}</span><h2 className="hero-price-heading">Find your flavour.</h2><p className="hero-price-intro">Explore the kitchen. Choose your favourite. Place your order.</p><div className="hero-price-items"><div className="hero-price-category"><b>Pork &amp; beef</b><small>FIRE-GRILLED FAVOURITES</small><a href="#grill-menu" onClick={()=>setActiveGrillCategory("pork-beef")}>ORDER NOW <ArrowUpRight size={12}/></a></div><div className="hero-price-category"><b>Chicken &amp; wings</b><small>MADE FOR THE CRAVING</small><a href="#grill-menu" onClick={()=>setActiveGrillCategory("chicken")}>ORDER NOW <ArrowUpRight size={12}/></a></div><div className="hero-price-category"><b>Sides &amp; extras</b><small>COMPLETE YOUR PLATE</small><a href="#grill-menu" onClick={()=>setActiveGrillCategory("sides")}>EXPLORE SIDES <ArrowUpRight size={12}/></a></div></div><div className="hero-price-footer"><span>GOOD FOOD. GOOD COMPANY.</span><a className="hero-menu-link" href="#grill-menu" onClick={()=>setActiveGrillCategory("all")}>VIEW FULL MENU <ArrowRight size={13}/></a></div></div>
<div className="hero-side-note">A LOCAL FAVOURITE IN THE MAKING <span>—</span> TEM PUB &amp; GRILL</div><div className="hero-bottom"><span>01 / TEM</span><span>GOOD FOOD · GOOD COMPANY</span><span>KEEP SCROLLING ↓</span></div>
</section></div>

      <section className={"grill-menu-section"+(siteContent["grill.background_media"]?.media_url?" tem-has-background":"")} style={{display:sectionVisible("grill-menu")?"":"none"}} id="grill-menu" aria-labelledby="grill-menu-title">
        <SectionBackgroundMedia url={siteContent["grill.background_media"]?.media_url} alt={siteContent["grill.background_media"]?.media_alt}/>
        <div className={"grill-heading-stage"+((siteContent["hero.background_video"]?.media_url||siteContent["hero.background_image"]?.media_url)?" has-media":"")}>
          {/* The hero's owner-uploaded opening video now plays behind the kitchen heading. */}
          <HeroBackgroundMedia videoUrl={siteContent["hero.background_video"]?.media_url} imageUrl={siteContent["hero.background_image"]?.media_url}/>
          <div className="grill-menu-heading">
            <div><h2 id="grill-menu-title">{copy("grill.heading","The fire is on. Find your plate.")}</h2></div>
            <p>{copy("grill.description","From pork and beef to flame-grilled chicken, wings, pap and golden fries. Explore the kitchen menu and build your order.")}</p>
          </div>
        </div>
        <div className="grill-menu-toolbar">
          <div className="grill-category-tabs" role="group" aria-label="Filter grill menu">
            {([{id:"all",label:"All favourites"},{id:"pork",label:"Pork"},{id:"beef",label:"Beef"},{id:"chicken",label:"Chicken"},{id:"wings",label:"Wings"},{id:"sides",label:"Pap & fries"}] as const).map(category => <button type="button" key={category.id} className={activeGrillCategory===category.id?"is-active":""} aria-pressed={activeGrillCategory===category.id} onClick={()=>setActiveGrillCategory(category.id)}>{category.label}</button>)}
          </div>
          <span className="grill-menu-count">{visibleGrillProducts.length} MENU CONCEPTS</span>
        </div>
        {menuLoading ? <div className="grill-menu-loading" role="status">Preparing the kitchen menu…</div> : (
          <div className="grill-product-grid">
            {visibleGrillProducts.map((product,index) => <article className="grill-product-card" key={product.id}>
              <button type="button" className="grill-product-image tem-product-open" onClick={()=>openProduct(product)} aria-label={"View "+product.name}><img src={product.image} alt={product.name} loading="lazy"/><span>0{index+1}</span></button>
              <div className="grill-product-info"><div className="grill-product-meta"><span>{product.portion_label||product.menuGroup?.toUpperCase()||"KITCHEN"}</span><span> TEM KITCHEN</span></div><h3>{product.name}</h3><strong className="grill-product-price">{product.is_demo || product.price<=0 ? "PRICE TBC" : money(product.price)}</strong><p>{product.description}</p><button type="button" className="grill-add-button" disabled={!product.is_demo && product.price<=0} onClick={()=>add(product)}>{product.price<=0 && !product.is_demo ? "Awaiting confirmed price" : "Order now"}</button></div>
            </article>)}
          </div>
        )}
        {grillProducts.some(product=>product.is_demo) && <p className="grill-preview-note">MENU DESIGN PREVIEW · Product descriptions, portions, availability and prices must be confirmed by TEM before ordering is activated.</p>}
        <div className="grill-menu-footer"><span>TEM PUB &amp; GRILL</span><button type="button" onClick={()=>setCartOpen(true)}>VIEW YOUR BASKET <PlasticCarrierBagIcon size={15}/></button></div>
      </section>

      <section className="bakery-transition" style={{display:sectionVisible("bakery-transition")?"":"none"}} aria-label="A cinematic transition from the grill into the bakery">
        <div className="bakery-transition-stage" style={siteContent["bakery.transition_heading"]?.media_url&&!isVideoMediaUrl(siteContent["bakery.transition_heading"].media_url)?{backgroundImage:"url("+siteContent["bakery.transition_heading"].media_url+")"}:undefined}>
          {/* An owner-uploaded video for this section plays behind the flour sequence. */}
          {isVideoMediaUrl(siteContent["bakery.transition_heading"]?.media_url||"") && <SectionBackgroundMedia url={siteContent["bakery.transition_heading"]?.media_url}/>}
          <div className="bakery-transition-copy">
            <h2>{copy("bakery.transition_heading","From the fire. Into the flour.")}</h2>
            <p>{copy("bakery.transition_description","The grill gives way to the warmth of the bakery. A little flour in the air, and something fresh is on its way.")}</p>
          </div>
          <div className="flour-clap-scene" aria-hidden="true">
            <ScrollSequence basePath="/assets/scroll-sequences/bakery" label="Baker clapping flour from their hands" scrub={0.5} endFraction={0.85} progressive />
          </div>
        </div>
      </section>

      <section className="bakery-story-track" style={{display:sectionVisible("bakery-story")?"":"none"}} id="bakery-story" aria-label="TEM Bakery product story">
        <div className="bakery-story-stage">
          <div className="bakery-story-brand">
            <span>{copy("bakery.story_label","03 / THE BAKERY")}</span>
            <span>FRESH FROM THE OVEN</span>
          </div>
          {bakeryStoryProducts.map((product, index) => {
            const lowerName = product.name.toLowerCase();
            const bulkQuantity = /fat cake|vetkoek/.test(lowerName) ? 200 : /yellow bread/.test(lowerName) ? 100 : /bread|loaf/.test(lowerName) ? 100 : /muffin/.test(lowerName) ? 200 : /scone/.test(lowerName) ? 100 : 100;
            const bulkProductLabel = /yellow bread/.test(lowerName) ? "yellow bread loaves" : /brown bread/.test(lowerName) ? "brown bread loaves" : /white bread/.test(lowerName) ? "white bread loaves" : /bread|loaf/.test(lowerName) ? product.name.toLowerCase()+" loaves" : /fat cake|vetkoek/.test(lowerName) ? "fat cakes" : /muffin/.test(lowerName) ? "muffins" : /scone/.test(lowerName) ? "scones" : product.name.toLowerCase();
            const bulkMessage = "Hi TEM Bakery, I'd like to request a quote for "+bulkQuantity+" "+bulkProductLabel+". Please confirm availability, lead time and pricing.";
            const bulkReady = Boolean(settings?.whatsapp_number || settings?.email);
            const bulkHref = settings?.whatsapp_number
              ? whatsappHref(settings.whatsapp_number, bulkMessage)
              : settings?.email ? "mailto:"+settings.email+"?subject="+encodeURIComponent("TEM Bakery bulk order quote")+"&body="+encodeURIComponent(bulkMessage) : "";
            return (
            <article className="bakery-scene" data-bakery-scene key={product.id}>
              <div className="bakery-scene-visual">
                <img src={product.image} alt={product.name} loading={index === 0 ? "eager" : "lazy"} />
              </div>
              <div className="bakery-scene-copy">
                <span className="bakery-scene-kicker">THE TEM BAKERY <i>—</i> MADE FRESH</span>
                <span className="bakery-scene-number">0{index + 1}</span>
                <h2>{product.name}</h2>
                <p>{product.description}</p>
                <div className="bakery-product-detail">
                  <span>{product.id.includes("scones") ? "5 PER PACK" : product.id.includes("yellow-bread") ? "SOLD PER LOAF" : product.id.includes("white-bread") || product.id.includes("brown-bread") ? "SOLD INDIVIDUALLY" : "BAKERY FAVOURITE"}</span>
                  <strong>{product.price > 0 ? money(product.price) : "PRICE TO BE CONFIRMED"}</strong>
                </div>
                <button className="bakery-add-button" type="button" disabled={product.price <= 0} onClick={() => add(product)}>
                  Buy now
                </button>
                <aside className="bakery-bulk-inline" aria-label="Bakery bulk order enquiries">
                  <div className="bakery-bulk-inline-copy">
                    <span className="hero-price-kicker">TEM BAKERY · MADE TO ORDER</span>
                    <h3>Made for a bigger table.</h3>
                    <p>Planning {bulkQuantity} {bulkProductLabel}? Ask TEM for a tailored bulk-order quote, availability and lead time.</p>
                  </div>
                  <div className="bakery-bulk-inline-actions">
                    {bulkReady
                      ? <a href={bulkHref} data-wa-context="bulk" target={settings?.whatsapp_number ? "_blank" : undefined} rel={settings?.whatsapp_number ? "noreferrer" : undefined}>REQUEST A BULK QUOTE <ArrowUpRight size={13}/></a>
                      : <button type="button" className="bakery-bulk-disabled" disabled aria-disabled="true" title="The owner must add a WhatsApp number or email in the admin portal before enquiries can be sent">REQUEST A BULK QUOTE</button>}
                  </div>
                </aside>
              </div>
            </article>
          );})}
        </div>
      </section>

      <section className={"bakery-collection"+(siteContent["bakery.collection_background_media"]?.media_url?" tem-has-background":"")} style={{display:sectionVisible("bakery-collection")?"":"none"}} id="bakery-collection">
        <SectionBackgroundMedia url={siteContent["bakery.collection_background_media"]?.media_url} alt={siteContent["bakery.collection_background_media"]?.media_alt}/>
        <div className="bakery-collection-heading">
          <div>
            <span className="section-kicker">THE TEM BAKERY COLLECTION</span>
            <h2>{copy("bakery.collection_heading","Good things, freshly made.")}</h2>
          </div>
          <p>{copy("bakery.collection_description","From golden vetkoek and soft muffins to everyday loaves, explore the TEM bakery favourites. Choose a treat and add available items to your basket.")}</p>
        </div>
        {bakeryProducts.some(product => product.is_demo) && <p className="bakery-demo-note">PREVIEW CATALOGUE · Supplied prices are reflected; product imagery and final availability remain subject to owner verification.</p> }
        {menuLoading ? <div className="bakery-loading" role="status">Preparing the bakery collection…</div> : (
          <div className="bakery-product-grid">
            {bakeryProducts.map((product) => (
              <article className="bakery-product-card" key={product.id}>
                <button type="button" className="bakery-card-image tem-product-open" onClick={()=>openProduct(product)} aria-label={"View "+product.name}>
                  <img src={product.image} alt={product.name} loading="lazy"/>
                </button>
                <div className="bakery-card-meta"><span>FRESH FROM TEM</span>{(() => { const unit = product.id.includes("scones") ? "5 PER PACK" : product.id.includes("yellow-bread") ? "PER LOAF" : product.id.includes("white-bread") || product.id.includes("brown-bread") ? "EACH" : ""; return <span className={unit ? undefined : "is-generic"}>{unit || "BAKERY FAVOURITE"}</span>; })()}</div>
                <div className="bakery-card-title"><h3>{product.name}</h3><strong>{product.price > 0 ? money(product.price) : "TBC"}</strong></div>
                <p>{product.description}</p>
                <button type="button" className="bakery-card-add" disabled={product.price <= 0} onClick={() => add(product)}>
                  Buy now
                </button>
              </article>
            ))}
          </div>
        )}
        <div className="bakery-collection-foot">
          <span>TEM. PUB &amp; GRILL</span>
          <span>{bakeryProducts.length} BAKERY PRODUCTS <i>·</i> PRICES IN ZAR</span>
        </div>
      </section>

      <section className="pub-transition" style={{display:sectionVisible("pub-transition")?"":"none"}} id="pub-transition" aria-label="A toast into TEM Pub">
        <div className="pub-transition-stage" style={siteContent["pub.intro_heading"]?.media_url?{backgroundImage:"url("+siteContent["pub.intro_heading"].media_url+")"}:undefined}>
          <div className="pub-drop-camera">
            <div className="pub-toast-scene" aria-hidden="true">
              <ScrollSequence basePath="/assets/scroll-sequences/cheers" label="Friends raising and clinking their glasses" scrub={0.6} endFraction={0.62} progressive />
              <p className="pub-toast-caption">GOOD FRIENDS. GOOD TIMES.</p>
            </div>
            <div className="pub-transition-reveal">
              <h2>{copy("pub.intro_heading","Make room for good times.")}</h2>
              <p>{copy("pub.intro_description","Bring your people. Find your corner. Stay for another story.")}</p>
            </div>
          </div>
          <div className="pub-feature-grid pub-transition-features" aria-label="Three ways to enjoy TEM Pub and Grill">
          <article className="pub-feature pub-feature-pool">
            <img src={media("pub.pool_image","https://images.pexels.com/photos/7403848/pexels-photo-7403848.jpeg?auto=compress&cs=tinysrgb&w=1600")} alt={siteContent["pub.pool_image"]?.media_alt||"Friends playing billiards around a pool table with cues and balls"} loading="lazy"/>
            <div>
              <span>THE GAME IS ON</span>
              <h3>{copy("pub.pool_title","Your people. Your kind of place.")}</h3>
              <p>Rack 'em up. {copy("pub.pool_description","Good company and a little friendly competition.")}</p>
            </div>
          </article>
          <article className="pub-feature pub-feature-social">
            <img src={media("pub.drinks_image","https://images.unsplash.com/photo-1514362545857-3bc16c4c7d1b?auto=format&fit=crop&w=1200&q=85")} alt={siteContent["pub.drinks_image"]?.media_alt||"Drinks served in a warmly lit social setting"} loading="lazy"/>
            <div>
              <span>THE MOMENT</span>
              <h3>{copy("pub.drinks_title","Here is to being here.")}</h3>
              <p>{copy("pub.drinks_description","Drinks served in a warmly lit social setting.")}</p>
            </div>
          </article>
          <article className="pub-feature pub-feature-event" id="event-enquiries">
            <img src={media("pub.events_image","https://images.unsplash.com/photo-1511795409834-ef04bbd61622?auto=format&fit=crop&w=1500&q=88")} alt={siteContent["pub.events_image"]?.media_alt||"A gathering prepared for a special event at TEM"} loading="lazy"/>
            <div>
              <span>HOST AN EVENT</span>
              <h3>{copy("pub.events_title","Got an occasion in mind?")}</h3>
              <p>{copy("pub.events_description","Make it a TEM occasion. Tell us what you are planning and our team can help you explore the possibilities.")}</p>
              <div className="event-enquiry-links">
                {settings?.whatsapp_number ? <a href={whatsappHref(settings.whatsapp_number, "Hi TEM, I'd like to enquire about hosting an event.")} target="_blank" rel="noreferrer" data-wa-context="event">ENQUIRE ON WHATSAPP <ArrowUpRight size={15}/></a> : null}
                {settings?.email ? <a href={"mailto:"+settings.email+"?subject="+encodeURIComponent("TEM event enquiry")}>SEND AN EVENT ENQUIRY <ArrowUpRight size={15}/></a> : null}
                {!settings?.whatsapp_number && !settings?.email ? <span>Event enquiry contact details will appear here once confirmed by TEM.</span> : null}
              </div>
            </div>
          </article>
        </div>
        </div>
      </section>

      {(publicEvents.length>0||publicPromotions.length>0)&&sectionVisible("whats-on")&&<section className="tem-public-listing" id="whats-on"><div className="tem-public-heading"><span className="section-kicker">WHAT'S ON AT TEM</span><h2>{copy("whats-on.heading","What's happening at TEM?")}</h2><p>{copy("whats-on.description","Owner-published events and promotions.")}</p></div><div className="tem-public-cards">{[...publicEvents.map(x=>({...x,kind:"EVENT"})),...publicPromotions.map(x=>({...x,kind:"PROMOTION"}))].map(item=><article key={item.kind+item.id}>{item.image_url&&<img src={item.image_url} alt={item.title}/>}<span>{item.kind}</span><h3>{item.title}</h3><p>{item.description}</p>{item.starts_at&&<small>{new Date(item.starts_at).toLocaleString("en-ZA")}</small>}</article>)}</div></section>}
      {publicGallery.length>0&&sectionVisible("gallery")&&<section className="tem-public-gallery" id="tem-gallery"><div className="tem-public-heading"><span className="section-kicker">A LOOK INSIDE TEM</span><h2>{copy("gallery.heading","The TEM experience.")}</h2><p>{copy("gallery.description","Moments, food and good company.")}</p></div><div className="tem-gallery-grid">{publicGallery.map(item=><figure key={item.id}><img src={item.image_url} alt={item.alt_text||item.title||"TEM gallery image"}/>{item.title&&<figcaption>{item.title}</figcaption>}</figure>)}</div></section>}
      <section className={"find-tem-section find-tem-premium"+(siteContent["location.background_media"]?.media_url?" tem-has-background":"")} style={{display:sectionVisible("find-tem")?"":"none"}} id="find-tem">
        <SectionBackgroundMedia url={siteContent["location.background_media"]?.media_url} alt={siteContent["location.background_media"]?.media_alt}/>
        <div className="find-tem-copy find-tem-premium-copy">
          <FlickerHeading text={copy("location.heading","We will leave a light on.")}/>
          <p>{copy("location.description","Good food, familiar faces and a place to unwind. Find your way to TEM.")}</p>
          <div className="find-tem-details find-tem-premium-details">
            <div className="find-tem-detail-column"><span>OUR AREA</span><strong>{settings?.address ? displaySetting(settings.address, "Mapale Village, Mopani") : "Mapale Village, Mopani"}</strong></div>
            <div className="find-tem-detail-column"><span>PROVINCE</span><strong>Limpopo, South Africa</strong></div>
            <div className="find-tem-detail-column"><span>OPENING HOURS</span><strong>{displaySetting(settings?.opening_hours, "Hours to be confirmed")}</strong></div>
            {settings?.phone && <div className="find-tem-detail-column"><span>CALL US</span><strong>{displaySetting(settings.phone, "Contact details to be confirmed")}</strong></div>}
          </div>
        </div>
        <div className="find-tem-map-panel">
          <div className="find-tem-map-heading"><span>FIND US IN LIMPOPO</span><span className="find-tem-map-live"><i/> MAP PREVIEW</span></div>
          <div className="find-tem-map-frame">
            <iframe title="Map showing Mapale Village in Mopani, Limpopo" src="https://maps.google.com/maps?q=Mapale%20Village%2C%20Mopani%2C%20Limpopo%2C%20South%20Africa&t=&z=12&ie=UTF8&iwloc=&output=embed" loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen />
            <div className="find-tem-map-overlay"><span className="find-tem-map-marker">T</span><span className="find-tem-map-label">TEM PUB &amp; GRILL<small>MAPALE VILLAGE · MOPANI</small></span></div>
          </div>
          <div className="find-tem-map-footer"><span>MAPALE VILLAGE, MOPANI</span><a href="https://www.google.com/maps/search/?api=1&query=Mapale+Village%2C+Mopani%2C+Limpopo%2C+South+Africa" target="_blank" rel="noreferrer">OPEN IN GOOGLE MAPS <ArrowUpRight size={13}/></a></div>
        </div>
        <div className="find-tem-directions-wrap">
          <a className="pub-outline-link find-tem-directions" href="https://www.google.com/maps/dir/?api=1&destination=Mapale+Village%2C+Mopani%2C+Limpopo%2C+South+Africa" target="_blank" rel="noreferrer">GET DIRECTIONS <ArrowUpRight size={15}/></a>
          <span className="find-tem-map-note">Exact pin coming soon · Google Maps</span>
        </div>
      </section>

      <footer className="site-footer bakery-footer tem-complete-footer" aria-label="TEM Pub and Grill footer">
        <div className="tem-footer-main">
          <div className="tem-footer-brand">
            <a className="wordmark footer-mark" href="#top" aria-label="TEM Pub and Grill home">TEM<span className="wordmark-period">.</span><small>PUB &amp; GRILL</small></a>
            <p>{copy("footer.tagline","Good food. Good company. Good times.")}</p>
            <span className="tem-footer-signoff">A PLACE FOR GOOD FOOD &amp; GOOD COMPANY.</span>
          </div>
          <nav className="tem-footer-column" aria-label="Explore TEM">
            <h3>EXPLORE</h3>
            <a href="#grill-menu">Kitchen &amp; Grill</a>
            <a href="#bakery-story">The Bakery</a>
            <a href="#bakery-collection">Bakery Collection</a>
            <a href="#tem-pub">TEM Pub</a>
            {publicEvents.length>0||publicPromotions.length>0 ? <a href="#whats-on">What’s On</a> : null}
            {publicGallery.length>0 ? <a href="#tem-gallery">Gallery</a> : null}
          </nav>
          <div className="tem-footer-column tem-footer-contact">
            <h3>GET IN TOUCH</h3>
            {settings?.phone ? <a href={"tel:"+displaySetting(settings.phone,"").replace(/[^+\d]/g,"")}>Call {displaySetting(settings.phone,"Contact TEM")}</a> : null}
            {settings?.email ? <a href={"mailto:"+displaySetting(settings.email,"")}>Email TEM</a> : null}
            {settings?.whatsapp_number ? <a href={whatsappHref(displaySetting(settings.whatsapp_number,""), "Hi TEM, I'd like to get in touch.")} target="_blank" rel="noreferrer" data-wa-context="contact">Chat on WhatsApp <ArrowUpRight size={12}/></a> : null}
            <a href="https://www.google.com/maps/dir/?api=1&destination=Mapale+Village%2C+Mopani%2C+Limpopo%2C+South+Africa" target="_blank" rel="noreferrer">Get directions <ArrowUpRight size={12}/></a>
            <span>{displaySetting(settings?.address,"Mapale Village, Mopani, Limpopo")}</span>
            <span>{displaySetting(settings?.opening_hours,"Opening hours to be confirmed")}</span>
          </div>
        </div>
        <div className="tem-footer-bottom">
          <span>© {new Date().getFullYear()} TEM PUB &amp; GRILL. ALL RIGHTS RESERVED.</span>
          <span>MADE FOR GOOD TIMES · LIMPOPO, SOUTH AFRICA</span>
          <span className="tem-footer-credit">Golden fries video: <a href="https://www.vecteezy.com/free-videos/french-fries" target="_blank" rel="noreferrer">French Fries Stock Videos by Vecteezy</a></span>
          <CookiePreferencesLink/>
          <a href="/admin" rel="nofollow">OWNER ACCESS <ArrowUpRight size={12}/></a>
        </div>
      </footer>

      <section className="tem-brand-signature" aria-label="TEM Pub and Grill brand signature">
        <div className="tem-signature-inner">
          <span className="tem-signature-overline">GOOD FOOD · GOOD COMPANY · GOOD TIMES</span>
          <svg className="tem-signature-art" viewBox="0 0 1200 250" role="img" aria-labelledby="tem-signature-title">
            <title id="tem-signature-title">TEM Pub and Grill</title>
            <text className="tem-signature-main" x="600" y="166" textAnchor="middle">TEM</text>
            <path className="tem-signature-rule" d="M250 194 H950" />
            <text className="tem-signature-sub" x="600" y="226" textAnchor="middle">PUB &amp; GRILL</text>
          </svg>
          <span className="tem-signature-footnote">UNTIL THE NEXT GOOD TIME.</span>
          <nav className="tem-signature-socials" aria-label="TEM social media">
            {(["whatsapp","facebook","tiktok"] as const).map(platform => {
              const href = configuredSocialUrl(siteContent["social."+platform]?.content, platform);
              return href
                ? <a key={platform} href={href} target="_blank" rel="noreferrer" aria-label={"TEM on "+(platform==="whatsapp"?"WhatsApp":platform==="facebook"?"Facebook":"TikTok")}><BrandSocialIcon platform={platform}/></a>
                : <span key={platform} className="is-unconfigured" aria-label={(platform==="whatsapp"?"WhatsApp":platform==="facebook"?"Facebook":"TikTok")+" profile not configured"} title="Add the official profile in Owner Admin → Website content"><BrandSocialIcon platform={platform}/></span>;
            })}
          </nav>
        </div>
      </section>

      {itemCount > 0 && !cartOpen && <button className="mobile-cart-summary" onClick={() => setCartOpen(true)} aria-label={"Open basket with " + itemCount + " items"}><span><PlasticCarrierBagIcon size={17}/><b>{itemCount} {itemCount === 1 ? "item" : "items"}</b></span><strong>{money(subtotal)}</strong><ArrowRight size={17}/></button>}
      {cartOpen && <div className="drawer-backdrop" onMouseDown={e => {if(e.target===e.currentTarget)setCartOpen(false);}}><aside className="cart-drawer"><div className="drawer-head"><div><span className="section-kicker">YOUR SELECTION</span><h2>The basket <em>({itemCount})</em></h2></div><button className="icon-button" onClick={() => setCartOpen(false)} aria-label="Close basket"><X/></button></div>
        {cart.length===0 ? <div className="empty-cart"><PlasticCarrierBagIcon size={30}/><h3>Nothing on the table yet.</h3><p>Explore the menu and add something that catches your eye.</p><button className="button button-dark" onClick={() => setCartOpen(false)}>Explore menu <ArrowRight size={16}/></button></div> : <><div className="cart-lines">{cart.map(line=><div className="cart-line" key={line.key}><img src={line.product.image} alt=""/><div className="cart-line-info"><b>{line.product.name}</b>{(optionSummary(line.product.options,line.options)||line.note) && <small className="cart-line-options">{[optionSummary(line.product.options,line.options),line.note?"“"+line.note+"”":""].filter(Boolean).join(" · ")}</small>}<span>{line.product.is_demo || line.product.price<=0 ? "PRICE TBC" : money(lineUnitPrice(line))}</span><div className="quantity-control"><button onClick={() => changeQuantity(line.key,-1)} aria-label="Decrease quantity"><Minus size={13}/></button><span>{line.quantity}</span><button onClick={() => changeQuantity(line.key,1)} aria-label="Increase quantity"><Plus size={13}/></button></div></div><strong>{line.product.is_demo || line.product.price<=0 ? "TBC" : money(lineUnitPrice(line)*line.quantity)}</strong></div>)}</div><div className="cart-total"><span>{isPreviewBasket ? "Preview subtotal" : "Subtotal"}</span><b>{cart.some(line=>line.product.is_demo || line.product.price<=0) ? "To be confirmed" : money(subtotal)}</b></div>{basketWhatsApp && <div className="cart-whatsapp"><a className="tem-wa-button" href={basketWhatsApp} target="_blank" rel="noopener noreferrer" data-wa-context="basket" data-wa-item={cart.map(line=>line.product.name).join(", ").slice(0,90)}><WhatsAppGlyph/> Send this basket on WhatsApp</a><small>Opens WhatsApp with your basket. Your basket stays here, and nothing is ordered or paid until TEM confirms.</small></div>}{isPreviewBasket ? <><div className="cart-demo-warning"><Sparkles size={16}/><span>This is a demonstration basket. No order will be sent and no payment will be taken. TEM's menu, fulfilment and ordering settings are awaiting owner confirmation.</span></div>{!demoCheckoutOpen ? <button className="button button-dark full-button" onClick={() => setDemoCheckoutOpen(true)}>Preview checkout <ArrowRight size={16}/></button> : <DemoCheckoutForm collectionEnabled={Boolean(settings?.collection_enabled)} deliveryEnabled={Boolean(settings?.delivery_enabled)} onBack={() => setDemoCheckoutOpen(false)} />}</> : <CheckoutForm cart={cart} onOrderSaved={() => setSavedOrders(loadSavedOrders())} collectionEnabled={Boolean(settings?.collection_enabled)} deliveryEnabled={Boolean(settings?.delivery_enabled)} onBack={() => setCartOpen(false)} />}</>}
      </aside></div>}
      {whatsappNumberSet && !cartOpen && !detailProduct && !optionsProduct && <a className={"tem-wa-float"+(itemCount>0?" is-raised":"")} href={whatsappHref(settings!.whatsapp_number, "Hello TEM Pub & Grill. I'd like some help with an order.")} target="_blank" rel="noopener noreferrer" aria-label="Chat with TEM on WhatsApp" data-wa-context="floating"><WhatsAppGlyph size={27}/></a>}
      {detailProduct && <ProductDetailDialog key={detailProduct.id} product={detailProduct} money={money} onClose={closeProduct} onAdd={(product, quantity) => { closeProduct(); add(product, quantity); }} shareUrl={productUrl(detailProduct.slug)} whatsappFor={whatsappNumberSet ? quantity => whatsappHref(settings!.whatsapp_number, productEnquiryMessage({ name: detailProduct.name, slug: detailProduct.slug, quantity, price: detailProduct.is_demo ? undefined : detailProduct.price, money })) : undefined}/>}
      <AnalyticsConsent/>
    </main>
  );
}

export default function App() {
  const [authLanding,setAuthLanding] = useState(false);
  const path = window.location.pathname.replace(/\/+$/, "") || "/";
  const search = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const authType = search.get("type") || hash.get("type") || "";
  const authTypes = ["invite", "recovery", "signup", "email"];
  const hasAuthPayload = [search, hash].some(params =>
    ["code", "token_hash", "access_token", "refresh_token", "error", "error_code"].some(key => params.has(key))
  );
  const authCallback = path === "/auth/callback" || hasAuthPayload || authTypes.includes(authType) || Boolean(readAuthSetup());

  useEffect(() => {
    if (path !== "/" || !supabase || authCallback) return;
    let active = true;
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active || !session || !["SIGNED_IN", "PASSWORD_RECOVERY"].includes(event)) return;
      // Supabase can fall back to the Site URL when an email template ignores RedirectTo.
      // A successful auth callback at the homepage must still enter password onboarding.
      if (event === "SIGNED_IN" && !readAuthSetup()) return;
      const setupPortal = readAuthSetup()?.portal;
      window.history.replaceState({}, "", setupPortal ? "/set-password?portal=" + setupPortal : "/set-password");
      setAuthLanding(true);
    });
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, [path, authCallback]);

  if (path === "/admin" || path === "/staff" || path === "/manage" || path === "/set-password" || authCallback || authLanding) return <OwnerStaffPortal />;
  return <PublicSite />;
}
