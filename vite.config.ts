import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import temSeo from "./scripts/seo/vite-plugin-tem-seo.mjs";

export default defineConfig({
  plugins: [react(), temSeo()],
  server: { host: "0.0.0.0" },
  build: {
    // Hashed bundles live under /static/ so they can be cached immutably,
    // while unhashed files in public/assets/ keep a short, revalidating cache.
    assetsDir: "static",
  },
});
