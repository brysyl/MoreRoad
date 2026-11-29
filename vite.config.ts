import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import fs from "fs";
import path from "path";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  // Load strictly VITE_-prefixed public/client configuration for browser builds.
  // Server-only GEMINI_API_KEY is intentionally never injected into client JS.
  const viteEnv = loadEnv(mode, process.cwd(), "VITE_");
  const viteApiBaseUrl = (
    viteEnv.VITE_API_BASE_URL ??
    process.env.VITE_API_BASE_URL ??
    ""
  ).trim();
  const viteCloudModel = (
    viteEnv.VITE_GEMINI_CLOUD_MODEL ??
    process.env.VITE_GEMINI_CLOUD_MODEL ??
    ""
  ).trim();
  const viteGeminiApiKey = (
    viteEnv.VITE_GEMINI_API_KEY ??
    process.env.VITE_GEMINI_API_KEY ??
    ""
  ).trim();

  return {
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: "copy-unbundled-src-assets",
        apply: "build",
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, "dist");
          const srcAssets = path.resolve(import.meta.dirname, "src/assets");
          const distAssets = path.resolve(distDir, "src/assets");
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
        },
      },
    ],
    define: {
      "import.meta.env.VITE_API_BASE_URL": JSON.stringify(viteApiBaseUrl),
      "import.meta.env.VITE_GEMINI_CLOUD_MODEL": JSON.stringify(viteCloudModel),
      "import.meta.env.VITE_GEMINI_API_KEY": JSON.stringify(viteGeminiApiKey),
    },
    resolve: {
      alias: {
        "@": path.resolve(import.meta.dirname, "."),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== "true",
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === "true" ? null : {},
    },
  };
});
