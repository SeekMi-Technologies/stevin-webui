import { StrictMode } from "react"
import { createRoot } from "react-dom/client"

import "./index.css"
import { DraftGuardProvider } from "@/components/draft-guard"
import { tryChunkReload } from "@/lib/chunk-reload"
import App from "./App.tsx"
import { ThemeProvider } from "@/components/theme-provider.tsx"
import { QueryProvider } from "@/session"

// When a newer deploy removes hashed CSS/JS preloads while this tab stayed open, reload once
// cleanly instead of surfacing an uncaught preload error.
window.addEventListener("vite:preloadError", (event) => {
  if (tryChunkReload()) event.preventDefault()
})

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryProvider>
      <ThemeProvider>
        <DraftGuardProvider><App /></DraftGuardProvider>
      </ThemeProvider>
    </QueryProvider>
  </StrictMode>
)
