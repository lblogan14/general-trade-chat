import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Load env from the repo root so the single root .env (with VITE_API_BASE_URL)
  // is read in the browser too — not just by the dev proxy below. In production,
  // set VITE_API_BASE_URL at build time so the app calls the real API origin;
  // in dev it can stay unset and rely on the proxy.
  envDir: "..",
  server: {
    port: 5173,
    // Proxy API calls to the backend in dev (used when VITE_API_BASE_URL is unset).
    proxy: {
      "/api": {
        target: process.env.VITE_API_BASE_URL ?? "http://localhost:3001",
        changeOrigin: true,
      },
    },
  },
});
