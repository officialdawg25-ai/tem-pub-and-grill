import { mkdir, readFile, readdir, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { unzipSync } from "fflate";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceDir = path.join(root, "media-source", "scroll-sequences", "source-zips");
const outputRoot = path.join(root, "public", "assets", "scroll-sequences");
const jobs = [
  { source: "bakery transition section_frames.zip", target: "bakery" },
  { source: "65165_frames.zip", target: "cheers" },
];

for (const job of jobs) {
  const archivePath = path.join(sourceDir, job.source);
  const archive = await readFile(archivePath);
  const entries = unzipSync(archive);
  const frames = Object.keys(entries)
    .filter(name => /\.(jpe?g|png|webp)$/i.test(name) && !name.endsWith("/"))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  if (frames.length !== 46) {
    throw new Error(`Expected 46 frames in ${job.source}; found ${frames.length}.`);
  }
  const destination = path.join(outputRoot, job.target);
  await rm(destination, { recursive: true, force: true });
  await mkdir(destination, { recursive: true });
  for (let index = 0; index < frames.length; index++) {
    const filename = `frame-${String(index + 1).padStart(4, "0")}.webp`;
    await sharp(Buffer.from(entries[frames[index]]))
      .rotate()
      .resize({ width: 1440, height: 1080, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 78, effort: 4, smartSubsample: true })
      .toFile(path.join(destination, filename));
  }
  console.log(`Processed ${frames.length} ${job.target} frames from ${job.source}`);
}
