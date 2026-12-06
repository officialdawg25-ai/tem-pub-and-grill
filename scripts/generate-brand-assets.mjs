// One-off generator for TEM's favicon, touch icon, logo and Open Graph card.
// Run with `npm run brand:assets` and commit the output in public/.
// The artwork is the site's existing text wordmark ("TEM." with the copper
// period on charcoal), not a new logo. Replace these files when the owner
// supplies an official logo.
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "public");
const FONT = "Arial, 'Liberation Sans', FreeSans, Helvetica, sans-serif";
const CHARCOAL = "#171615", IVORY = "#f4efe7", COPPER = "#b77c47", MUTED = "#cfc2b2";

const iconSvg = size => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64">
<rect width="64" height="64" rx="12" fill="${CHARCOAL}"/>
<text x="29" y="46" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="40" letter-spacing="-3" fill="${IVORY}">T</text>
<circle cx="47" cy="43" r="4.2" fill="${COPPER}"/>
</svg>`;

const ogSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
<defs><radialGradient id="g" cx="30%" cy="35%" r="85%"><stop offset="0" stop-color="#3a3029"/><stop offset="1" stop-color="${CHARCOAL}"/></radialGradient></defs>
<rect width="1200" height="630" fill="url(#g)"/>
<text x="96" y="118" font-family="${FONT}" font-size="20" letter-spacing="5" fill="${MUTED}">MAPALE VILLAGE · MOPANI · LIMPOPO</text>
<text x="88" y="372" font-family="${FONT}" font-weight="700" font-size="250" letter-spacing="-20" fill="${IVORY}">TEM</text>
<circle cx="592" cy="352" r="22" fill="${COPPER}"/>
<text x="100" y="440" font-family="${FONT}" font-weight="600" font-size="34" letter-spacing="10" fill="${IVORY}">PUB &amp; GRILL</text>
<path d="M100 486 H1100" stroke="${COPPER}" stroke-width="2" opacity=".65"/>
<text x="100" y="540" font-family="${FONT}" font-size="26" letter-spacing="4" fill="${MUTED}">GOOD FOOD · GOOD COMPANY · GOOD TIMES</text>
</svg>`;

// Minimal ICO container holding PNG images (supported by all current browsers).
function ico(pngs) {
  const header = Buffer.alloc(6); header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(pngs.length, 4);
  let offset = 6 + 16 * pngs.length;
  const entries = pngs.map(({ size, data }) => {
    const e = Buffer.alloc(16);
    e.writeUInt8(size >= 256 ? 0 : size, 0); e.writeUInt8(size >= 256 ? 0 : size, 1);
    e.writeUInt16LE(1, 4); e.writeUInt16LE(32, 6); e.writeUInt32LE(data.length, 8); e.writeUInt32LE(offset, 12);
    offset += data.length; return e;
  });
  return Buffer.concat([header, ...entries, ...pngs.map(p => p.data)]);
}

await mkdir(path.join(out, "brand"), { recursive: true });
const png = size => sharp(Buffer.from(iconSvg(size))).resize(size, size).png({ compressionLevel: 9 }).toBuffer();
await writeFile(path.join(out, "brand", "tem-icon.svg"), iconSvg(64));
await writeFile(path.join(out, "brand", "apple-touch-icon.png"), await png(180));
await writeFile(path.join(out, "brand", "tem-icon-192.png"), await png(192));
await writeFile(path.join(out, "brand", "tem-logo-512.png"), await png(512));
await writeFile(path.join(out, "favicon.ico"), ico([{ size: 16, data: await png(16) }, { size: 32, data: await png(32) }, { size: 48, data: await png(48) }]));
await sharp(Buffer.from(ogSvg)).jpeg({ quality: 86, mozjpeg: true }).toFile(path.join(out, "brand", "tem-og-1200x630.jpg"));
await writeFile(path.join(out, "site.webmanifest"), JSON.stringify({
  name: "TEM Pub & Grill", short_name: "TEM", lang: "en-ZA", start_url: "/", display: "browser",
  background_color: CHARCOAL, theme_color: CHARCOAL,
  icons: [
    { src: "/brand/tem-icon-192.png", sizes: "192x192", type: "image/png" },
    { src: "/brand/tem-logo-512.png", sizes: "512x512", type: "image/png" },
  ],
}, null, 2) + "\n");
console.log("TEM brand assets written to public/");
