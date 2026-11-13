import { resolve } from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

// In production Traefik sends these paths to core on the same host. The dev server does the
// same, so `npm run dev` talks to a local core (`hl run`, :8080 by default). Run core with
// HL_PUBLIC_URL=http://localhost:5173: the Live socket only opens for that exact Origin.
const core = process.env.HL_CORE_URL ?? "http://localhost:8080"
const toCore = { target: core, changeOrigin: false, ws: true }

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": resolve(import.meta.dirname, "./src"),
    },
  },
  server: {
    proxy: {
      "^/(api|auth|webhook|static|docs)(/|$)": toCore,
      "^/(openapi\\.json|healthz|readyz|version)$": toCore,
      "^/mcps/(oauth/callback|[^/]+/authorize)$": toCore,
    },
  },
})
