// Post-build technical SEO checks for TEM Pub & Grill (runs in CI).
// Usage: node scripts/seo/validate-seo.mjs [distDir]
// Fails (exit 1) on any regression that could harm indexing or expose private routes.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { resolveSiteUrl } from "./business.mjs";

const dist = path.resolve(process.argv[2] || "dist");
const siteUrl = resolveSiteUrl(process.env, { warn() {} });
const errors = [], notes = [];
const fail = message => errors.push(message);
const read = file => readFileSync(path.join(dist, file), "utf8");
const count = (text, re) => (text.match(re) || []).length;
const decode = text => text.replace(/&quot;/g, "\"").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

// ---- index.html -----------------------------------------------------------
const html = read("index.html");
if (!/<html lang="en-ZA">/.test(html)) fail("index.html: missing lang=\"en-ZA\"");
if (count(html, /<title>/g) !== 1) fail("index.html: expected exactly one <title>");
const title = decode((html.match(/<title>([^<]*)<\/title>/) || [])[1] || "");
if (title.length < 20 || title.length > 70) fail(`index.html: title length ${title.length} outside 20–70: "${title}"`);
const description = decode((html.match(/<meta name="description" content="([^"]*)"/) || [])[1] || "");
if (count(html, /<meta name="description"/g) !== 1) fail("index.html: expected exactly one meta description");
if (description.length < 70 || description.length > 170) fail(`index.html: meta description length ${description.length} outside 70–170`);
if (/<meta name="robots" content="[^"]*noindex/i.test(html)) fail("index.html: public homepage must not be noindex");
if (count(html, /<h1[\s>]/g) !== 1) fail("index.html: static shell must contain exactly one <h1>");
if (/pages\.dev|workers\.dev/i.test(html)) fail("index.html: contains a preview (*.pages.dev / *.workers.dev) URL");
if (/fonts\.googleapis\.com/.test(html)) fail("index.html: unused render-blocking Google Fonts stylesheet reintroduced");
for (const [label, re] of [["favicon", /rel="icon"/], ["og:title", /property="og:title"/], ["og:description", /property="og:description"/], ["twitter:card", /name="twitter:card"/]]) {
  if (!re.test(html)) fail(`index.html: missing ${label}`);
}
const canonicals = [...html.matchAll(/<link rel="canonical" href="([^"]+)"/g)].map(m => m[1]);
if (siteUrl) {
  if (canonicals.length !== 1 || canonicals[0] !== siteUrl) fail(`index.html: canonical must be exactly ${siteUrl} (found ${canonicals.join(", ") || "none"})`);
  if (!html.includes(`<meta property="og:url" content="${siteUrl}"/>`)) fail("index.html: og:url must equal the canonical URL");
  if (!/property="og:image" content="https:\/\//.test(html)) fail("index.html: og:image must be an absolute https URL");
} else {
  if (canonicals.length) fail("index.html: canonical emitted without a configured production domain");
  notes.push("VITE_SITE_URL not set: canonical/sitemap checks skipped (expected for preview builds).");
}
// JSON-LD must parse and must never contain review/rating markup.
const ldBlocks = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
if (!ldBlocks.length) fail("index.html: no JSON-LD structured data");
for (const block of ldBlocks) {
  let data;
  try { data = JSON.parse(block); } catch (error) { fail("index.html: invalid JSON-LD: " + error.message); continue; }
  const json = JSON.stringify(data);
  if (/aggregateRating|"Review"|reviewCount|ratingValue/.test(json)) fail("JSON-LD: rating/review markup is not permitted");
  const types = (data["@graph"] || []).flatMap(node => [].concat(node["@type"]));
  for (const required of ["WebSite", "WebPage", "Restaurant"]) if (!types.includes(required)) fail(`JSON-LD: missing ${required}`);
}

// ---- robots.txt -------------------------------------------------------------
if (!existsSync(path.join(dist, "robots.txt"))) fail("robots.txt missing");
else {
  const robots = read("robots.txt");
  if (/^Disallow:\s*\/\s*$/m.test(robots)) fail("robots.txt: site-wide Disallow: / found");
  if (!/^User-agent:\s*\*/m.test(robots)) fail("robots.txt: missing User-agent: *");
  if (siteUrl && !robots.includes(`Sitemap: ${siteUrl}sitemap.xml`)) fail("robots.txt: missing absolute Sitemap directive");
}

// ---- sitemap.xml ------------------------------------------------------------
const hasSitemap = existsSync(path.join(dist, "sitemap.xml"));
if (siteUrl && !hasSitemap) fail("sitemap.xml missing for a production build");
if (!siteUrl && hasSitemap) fail("sitemap.xml must not be emitted without a production domain");
if (hasSitemap) {
  const xml = read("sitemap.xml");
  if (!xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')) fail("sitemap.xml: missing XML declaration");
  if (!xml.includes('xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"')) fail("sitemap.xml: missing sitemap namespace");
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
  if (!locs.length) fail("sitemap.xml: no URLs");
  if (new Set(locs).size !== locs.length) fail("sitemap.xml: duplicate URLs");
  for (const loc of locs) {
    if (!loc.startsWith(siteUrl)) fail(`sitemap.xml: URL outside canonical domain: ${loc}`);
    if (/\/(admin|staff|manage|set-password|auth)\b/.test(loc)) fail(`sitemap.xml: private route listed: ${loc}`);
  }
  for (const lastmod of [...xml.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].map(m => m[1])) {
    if (Number.isNaN(Date.parse(lastmod))) fail(`sitemap.xml: invalid lastmod ${lastmod}`);
  }
  if (count(xml, /<url>/g) !== count(xml, /<\/url>/g)) fail("sitemap.xml: malformed <url> elements");
}

// ---- 404, headers, redirects -------------------------------------------------
if (!existsSync(path.join(dist, "404.html"))) fail("404.html missing: unknown URLs would return soft-404 HTTP 200");
else if (!/<meta name="robots" content="noindex"/.test(read("404.html"))) fail("404.html must be noindex");
const headers = existsSync(path.join(dist, "_headers")) ? read("_headers") : "";
for (const route of ["/admin", "/staff", "/manage", "/set-password", "/auth/*"]) {
  const block = headers.split(/\n(?=\S)/).find(chunk => chunk.split("\n")[0].trim() === route) || "";
  if (!/X-Robots-Tag:\s*noindex/i.test(block)) fail(`_headers: ${route} must send X-Robots-Tag: noindex`);
}
if (!/https:\/\/:project\.pages\.dev\/\*\s*\n\s*X-Robots-Tag:\s*noindex/i.test(headers)) fail("_headers: *.pages.dev must be noindex");
if (!/https:\/\/:worker\.:account\.workers\.dev\/\*\s*\n\s*X-Robots-Tag:\s*noindex/i.test(headers)) fail("_headers: *.workers.dev must be noindex");
for (const header of ["Content-Security-Policy", "X-Content-Type-Options", "Referrer-Policy", "Permissions-Policy"]) {
  if (!headers.includes(header + ":")) fail(`_headers: missing ${header}`);
}
const redirects = existsSync(path.join(dist, "_redirects")) ? read("_redirects") : "";
for (const route of ["/admin", "/staff", "/manage", "/set-password", "/auth/callback"]) {
  if (!new RegExp("^" + route.replace(/[/]/g, "\\/") + "\\s+\\/\\s+200", "m").test(redirects)) fail(`_redirects: ${route} must rewrite to / (200)`);
}

// ---- Bundles must not leak server secrets -----------------------------------
const staticDir = path.join(dist, "static");
for (const file of existsSync(staticDir) ? readdirSync(staticDir).filter(f => f.endsWith(".js")) : []) {
  const js = readFileSync(path.join(staticDir, file), "utf8");
  if (/service_role|SUPABASE_SERVICE_ROLE|sb_secret_|PAYFAST_PASSPHRASE|merchant_key\s*[:=]\s*["'][^"']+/i.test(js)) fail(`static/${file}: possible server secret in public bundle`);
}

for (const note of notes) console.log("ℹ " + note);
if (errors.length) {
  console.error(`✖ SEO validation failed (${errors.length}):\n - ` + errors.join("\n - "));
  process.exit(1);
}
console.log(`✔ SEO validation passed${siteUrl ? " for " + siteUrl : " (preview build)"}.`);
