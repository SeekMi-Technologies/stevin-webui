import { StrictMode } from "react"
import { createRoot } from "react-dom/client"

import "./index.css"
import { loadLocale } from "@/i18n"
import { tryChunkReload } from "@/lib/chunk-reload"

// When a newer deploy removes hashed CSS/JS preloads while this tab stayed open, reload once
// cleanly instead of surfacing an uncaught preload error.
window.addEventListener("vite:preloadError", (event) => {
  if (tryChunkReload()) event.preventDefault()
})

async function boot() {
  await loadLocale()
  const [{ default: App }, { DraftGuardProvider }, { ThemeProvider }, { QueryProvider }] = await Promise.all([
    import("./App.tsx"),
    import("@/components/draft-guard"),
    import("@/components/theme-provider.tsx"),
    import("@/session"),
  ])
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <QueryProvider>
        <ThemeProvider>
          <DraftGuardProvider><App /></DraftGuardProvider>
        </ThemeProvider>
      </QueryProvider>
    </StrictMode>
  )
}

void boot()
