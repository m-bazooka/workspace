import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

// The API origin is only known to the dev server. The browser calls same-origin
// paths (/health/ready), and Vite forwards the matching ones, so no CORS is needed.
const API_ORIGIN = "http://127.0.0.1:3001";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  build: {
    // tsc -b writes declaration files into dist/, so the bundle goes in its own folder.
    outDir: "dist/client",
  },
  server: {
    proxy: {
      "/health": API_ORIGIN,
      "/api": API_ORIGIN,
    },
  },
});
