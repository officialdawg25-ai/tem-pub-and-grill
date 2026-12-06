// Build-time search visibility layer for TEM Pub & Grill.
//
// Responsibilities (all derived from environment variables, never hard-coded
// to a preview domain):
//   * <head> metadata: title, description, robots, canonical, Open Graph,
//     Twitter card, favicons and search-engine verification tokens.
//   * Static JSON-LD entity graph (WebSite, WebPage, Restaurant/BarOrPub).
//   * A crawlable, semantic static summary inside #root that React replaces on
//     mount (the same facts the app renders; no hidden or divergent content).
//   * robots.txt, sitemap.xml (production domain only), 404.html and an
//     optional IndexNow key file.
import { execFileSync } from "node:child_process";
import { BUSINESS, SEO_COPY, resolveSiteUrl } from "./business.mjs";

const esc = value => String(value)
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// JSON inside <script type="application/ld+json"> must not be able to close the tag.
const jsonLd = value => JSON.stringify(value, null, 0).replace(/</g, "\\u003c");

/**
 * lastmod must reflect a meaningful content change, not the build time.
 * Use the commit date of the last change to the public site's source.
 */
function lastContentChange(root) {
  try {
    const out = execFileSync("git", ["log", "-1", "--format=%cI", "--", "index.html", "src", "public", "scripts/seo"], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    return /^\d{4}-\d{2}-\d{2}T/.test(out) ? out : null;
  } catch { return null; }
}

export function buildStructuredData(siteUrl) {
  const base = siteUrl ?? "/";
  const id = fragment => (siteUrl ? siteUrl + "#" + fragment : "#" + fragment);
  const business = {
    "@type": ["Restaurant", "BarOrPub"],
    "@id": id("business"),
    name: BUSINESS.name,
    alternateName: "TEM",
    slogan: BUSINESS.slogan,
    description: SEO_COPY.description,
    address: {
      "@type": "PostalAddress",
      addressLocality: BUSINESS.locality,
      addressRegion: BUSINESS.region,
      addressCountry: BUSINESS.countryCode,
    },
    areaServed: { "@type": "AdministrativeArea", name: `${BUSINESS.district}, ${BUSINESS.region}` },
  };
  if (siteUrl) {
    business.url = siteUrl;
    business.logo = { "@type": "ImageObject", "@id": id("logo"), url: siteUrl + "brand/tem-logo-512.png", width: 512, height: 512, caption: BUSINESS.name };
    business.image = [siteUrl + "brand/tem-og-1200x630.jpg"];
  }
  const website = {
    "@type": "WebSite",
    "@id": id("website"),
    name: BUSINESS.name,
    alternateName: "TEM",
    inLanguage: BUSINESS.language,
    publisher: { "@id": id("business") },
    ...(siteUrl ? { url: siteUrl } : {}),
  };
  const webpage = {
    "@type": "WebPage",
    "@id": id("webpage"),
    name: SEO_COPY.title,
    description: SEO_COPY.description,
    inLanguage: BUSINESS.language,
    isPartOf: { "@id": id("website") },
    about: { "@id": id("business") },
    ...(siteUrl ? { url: base, primaryImageOfPage: { "@type": "ImageObject", url: siteUrl + "brand/tem-og-1200x630.jpg" } } : {}),
  };
  return { "@context": "https://schema.org", "@graph": [website, webpage, business] };
}

function headTags({ siteUrl, env }) {
  const tags = [
    `<title>${esc(SEO_COPY.title)}</title>`,
    `<meta name="description" content="${esc(SEO_COPY.description)}"/>`,
    `<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1"/>`,
    `<meta name="application-name" content="${esc(BUSINESS.name)}"/>`,
    `<link rel="icon" href="/favicon.ico" sizes="32x32"/>`,
    `<link rel="icon" href="/brand/tem-icon.svg" type="image/svg+xml"/>`,
    `<link rel="apple-touch-icon" href="/brand/apple-touch-icon.png"/>`,
    `<link rel="manifest" href="/site.webmanifest"/>`,
    `<meta property="og:type" content="website"/>`,
    `<meta property="og:site_name" content="${esc(BUSINESS.name)}"/>`,
    `<meta property="og:locale" content="${BUSINESS.locale}"/>`,
    `<meta property="og:title" content="${esc(SEO_COPY.title)}"/>`,
    `<meta property="og:description" content="${esc(SEO_COPY.description)}"/>`,
    `<meta name="twitter:card" content="summary_large_image"/>`,
    `<meta name="twitter:title" content="${esc(SEO_COPY.title)}"/>`,
    `<meta name="twitter:description" content="${esc(SEO_COPY.description)}"/>`,
    `<meta name="geo.region" content="ZA-LP"/>`,
    `<meta name="geo.placename" content="${esc(BUSINESS.locality + ", " + BUSINESS.district)}"/>`,
  ];
  if (siteUrl) {
    const og = siteUrl + "brand/tem-og-1200x630.jpg";
    tags.push(
      `<link rel="canonical" href="${esc(siteUrl)}"/>`,
      `<meta property="og:url" content="${esc(siteUrl)}"/>`,
      `<meta property="og:image" content="${esc(og)}"/>`,
      `<meta property="og:image:type" content="image/jpeg"/>`,
      `<meta property="og:image:width" content="1200"/>`,
      `<meta property="og:image:height" content="630"/>`,
      `<meta property="og:image:alt" content="${esc(SEO_COPY.ogImageAlt)}"/>`,
      `<meta name="twitter:image" content="${esc(og)}"/>`,
      `<meta name="twitter:image:alt" content="${esc(SEO_COPY.ogImageAlt)}"/>`,
    );
  }
  const google = String(env.VITE_GOOGLE_SITE_VERIFICATION || "").trim();
  const bing = String(env.VITE_BING_SITE_VERIFICATION || "").trim();
  if (/^[\w-]{10,100}$/.test(google)) tags.push(`<meta name="google-site-verification" content="${esc(google)}"/>`);
  if (/^[\w-]{10,100}$/.test(bing)) tags.push(`<meta name="msvalidate.01" content="${esc(bing)}"/>`);
  tags.push(`<script type="application/ld+json" id="tem-ld-static">${jsonLd(buildStructuredData(siteUrl))}</script>`);
  return tags.join("\n    ");
}

// Pre-render shell. Mirrors the copy the React app renders by default so
// crawlers and link previewers that do not execute JavaScript see the same
// business identity; React replaces it as soon as it mounts.
function staticShell() {
  return `<div class="tem-static-shell">
      <header class="tem-static-header"><a href="/" class="tem-static-mark" aria-label="TEM Pub &amp; Grill home">TEM<span>.</span><small>PUB &amp; GRILL</small></a></header>
      <article class="tem-static-hero">
        <p class="tem-static-kicker">THE KITCHEN IS ON · ${esc(BUSINESS.locality.toUpperCase())}, ${esc(BUSINESS.district.toUpperCase())}</p>
        <h1><span>TEM Pub &amp; Grill</span> Made over fire.</h1>
        <p class="tem-static-lede">${esc(BUSINESS.slogan)} Good food, good company and good times in ${esc(BUSINESS.locality)}, ${esc(BUSINESS.district)}, ${esc(BUSINESS.region)}.</p>
        <nav aria-label="TEM departments"><ul>
          <li><a href="#grill-menu"><strong>Kitchen &amp; Grill</strong> Pork, beef, flame-grilled chicken, wings, pap and golden fries.</a></li>
          <li><a href="#bakery-collection"><strong>The Bakery</strong> Bread, muffins, scones and fat cakes, freshly made.</a></li>
          <li><a href="#pub-transition"><strong>TEM Pub</strong> Bring your people, find your corner, stay for another story.</a></li>
          <li><a href="#find-tem"><strong>Find TEM</strong> ${esc(BUSINESS.locality)}, ${esc(BUSINESS.district)}, ${esc(BUSINESS.region)}, ${esc(BUSINESS.countryName)}.</a></li>
        </ul></nav>
        <noscript><p class="tem-static-noscript">Turn on JavaScript to view the TEM menu and place an order.</p></noscript>
      </article>
    </div>`;
}

const SHELL_CSS = `.tem-static-shell{min-height:100svh;background:#29231e;color:#f4efe7;font-family:Arial,Helvetica,sans-serif;padding:0 7.2%}.tem-static-header{height:82px;display:flex;align-items:center}.tem-static-mark{color:#f4efe7;text-decoration:none;font-weight:700;font-size:27px;letter-spacing:-.09em}.tem-static-mark span{color:#b77c47}.tem-static-mark small{font-size:7px;letter-spacing:.22em;margin-left:9px;color:#cfc2b2}.tem-static-hero{max-width:760px;padding:12vh 0 8vh}.tem-static-kicker{font-size:11px;letter-spacing:.18em;color:#cfc2b2;margin:0 0 22px}.tem-static-hero h1{font-size:clamp(46px,9vw,112px);line-height:.92;letter-spacing:-.06em;margin:0 0 26px;font-weight:700}.tem-static-hero h1 span{display:block;font-size:.26em;letter-spacing:.02em;color:#b77c47;margin-bottom:.6em}.tem-static-lede{font-size:16px;line-height:1.7;max-width:540px;color:#e9e1d6}.tem-static-hero ul{list-style:none;padding:0;margin:40px 0 0;display:grid;gap:12px;font-size:13px;line-height:1.6;color:#cfc2b2}.tem-static-hero a{color:inherit;text-decoration:none}.tem-static-hero strong{color:#f4efe7;margin-right:8px}.tem-static-noscript{margin-top:28px;color:#f4efe7}`;

function notFoundPage(siteUrl) {
  const home = siteUrl ?? "/";
  return `<!doctype html>
<html lang="en-ZA"><head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>
<meta name="robots" content="noindex"/><title>Page not found | ${esc(BUSINESS.name)}</title>
<link rel="icon" href="/favicon.ico" sizes="32x32"/><link rel="icon" href="/brand/tem-icon.svg" type="image/svg+xml"/>
<style>${SHELL_CSS}.tem-static-hero a.tem-home{display:inline-block;margin-top:28px;padding:14px 22px;border:1px solid #b77c47;color:#f4efe7;letter-spacing:.14em;font-size:11px}</style></head>
<body style="margin:0"><div class="tem-static-shell"><header class="tem-static-header"><a href="${esc(home)}" class="tem-static-mark">TEM<span>.</span><small>PUB &amp; GRILL</small></a></header>
<main class="tem-static-hero"><p class="tem-static-kicker">404 · PAGE NOT FOUND</p><h1>This table is empty.</h1>
<p class="tem-static-lede">The page you were looking for is not at TEM. The kitchen, bakery and pub are all on our home page.</p>
<a class="tem-home" href="${esc(home)}">BACK TO TEM PUB &amp; GRILL</a></main></div></body></html>
`;
}

export function robotsTxt(siteUrl) {
  const lines = [
    "# TEM Pub & Grill: crawler policy",
    "# Private owner and staff portals are protected by authentication and sent",
    "# with an X-Robots-Tag: noindex header. They are deliberately NOT disallowed",
    "# here, so that search engines can see that noindex directive.",
    "User-agent: *",
    "Allow: /",
    "",
  ];
  if (siteUrl) lines.push(`Sitemap: ${siteUrl}sitemap.xml`, "");
  return lines.join("\n");
}

export function sitemapXml(siteUrl, lastmod) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
  <url>
    <loc>${esc(siteUrl)}</loc>${lastmod ? `\n    <lastmod>${lastmod}</lastmod>` : ""}
    <image:image><image:loc>${esc(siteUrl)}brand/tem-og-1200x630.jpg</image:loc></image:image>
  </url>
</urlset>
`;
}

export default function temSeo() {
  let siteUrl = null;
  let env = {};
  let root = process.cwd();
  return {
    name: "tem-seo",
    configResolved(config) {
      root = config.root;
      env = { ...process.env, ...config.env };
      siteUrl = resolveSiteUrl(env, config.logger ? { warn: m => config.logger.warn(m) } : console);
    },
    transformIndexHtml: {
      order: "pre",
      handler(html) {
        return html
          .replace("<!-- tem:seo-head -->", headTags({ siteUrl, env }) + `\n    <style id="tem-static-shell-css">${SHELL_CSS}</style>`)
          .replace("<!-- tem:static-shell -->", staticShell());
      },
    },
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "robots.txt", source: robotsTxt(siteUrl) });
      this.emitFile({ type: "asset", fileName: "404.html", source: notFoundPage(siteUrl) });
      if (siteUrl) this.emitFile({ type: "asset", fileName: "sitemap.xml", source: sitemapXml(siteUrl, lastContentChange(root)) });
      const indexNowKey = String(env.INDEXNOW_KEY || "").trim();
      if (/^[a-zA-Z0-9-]{8,128}$/.test(indexNowKey)) this.emitFile({ type: "asset", fileName: `${indexNowKey}.txt`, source: indexNowKey });
    },
  };
}
