import { resolve } from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig, loadEnv } from "vite"

// In production Traefik sends these paths to core on the same host. The dev server proxies
// them to Stevinbeta by default; set HL_CORE_URL=http://localhost:8080 for a local core
// (`hl run`, with HL_PUBLIC_URL=http://localhost:5173 so the Live socket accepts the Origin).
const core = process.env.HL_CORE_URL ?? "https://stevinbeta.stevin.app"
// A remote core (HL_CORE_URL=https://sandbox.stevin.app) is behind a proxy that routes by Host,
// so the Host must be its own; a local one keeps the browser's, which Live's Origin check needs.
const local = /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(core)
const toCore = { target: core, changeOrigin: !local, secure: true, ws: true }

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // The same test as isLiveAuth (src/lib/auth-api.ts): anything but "live" runs the demo, so it
  // must also carry the demo, or the console answers every request with the stub's error.
  const demo = (process.env.VITE_AUTH_MODE ?? loadEnv(mode, import.meta.dirname).VITE_AUTH_MODE ?? "live") !== "live"
  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: [
        // The demo's data and answers never reach a live build.
        ...(demo ? [] : [
          { find: /^@\/demo$/, replacement: resolve(import.meta.dirname, "./src/demo/live-stub.ts") },
          { find: /^@\/demo\/en$/, replacement: resolve(import.meta.dirname, "./src/demo/live-stub-en.ts") },
        ]),
        { find: "@", replacement: resolve(import.meta.dirname, "./src") },
      ],
    },
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              { name: "vendor-react", test: /node_modules\/(react|react-dom|scheduler)\//, priority: 30 },
              { name: "vendor-radix", test: /node_modules\/(radix-ui|@radix-ui)\//, priority: 25 },
              { name: "vendor-query", test: /node_modules\/@tanstack\//, priority: 20 },
              { name: "vendor-icons", test: /node_modules\/lucide-react\//, priority: 15 },
            ],
          },
        },
      },
    },
    server: {
      // A cloudflared quick tunnel reaches the dev server under a random *.trycloudflare.com
      // host — the way to show a local core to someone else's browser (web Live needs the
      // public HTTPS origin).
      allowedHosts: [".trycloudflare.com"],
      proxy: {
        "^/(api|auth|webhook|static|docs)(/|$)": toCore,
        "^/(openapi\\.json|healthz|readyz|version)$": toCore,
        "^/mcps/(oauth/callback|[^/]+/authorize)$": toCore,
      },
    },
  }
})
