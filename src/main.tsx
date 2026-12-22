import { Component, StrictMode, type ReactNode } from "react"
import { createRoot } from "react-dom/client"

import "./index.css"
import { lang, loadLocale } from "@/i18n"
import {
  chunkResourceFromError,
  clearChunkReloadMarker,
  isBackgroundPreloadOnly,
  isChunkLoadError,
  tryChunkReload,
} from "@/lib/chunk-reload"

// When a newer deploy removes hashed CSS/JS preloads while this tab stayed open, reload once
// cleanly instead of surfacing an uncaught preload error. Background page preloads are ignored
// so a missing unrelated chunk never interrupts the current page.
window.addEventListener("vite:preloadError", (event) => {
  if (isBackgroundPreloadOnly()) return
  const resource = chunkResourceFromError(event.payload)
  if (tryChunkReload({ resource })) event.preventDefault()
})

function BootFallbackView({ error }: { error: unknown }) {
  const isEn = lang === "en"
  const title = isEn ? "Failed to load application" : "页面启动失败"
  const description = isChunkLoadError(error) && navigator.onLine !== false
    ? (isEn
      ? "A new version may have been deployed or a required script failed to load. Reload to try again."
      : "可能发布了新版本，或入口脚本未能加载。请重新加载页面后再试。")
    : (isEn
      ? "An unexpected error occurred while starting the app. Reload to try again."
      : "应用启动时遇到异常，请重新加载页面后再试。")
  const retryLabel = isEn ? "Reload page" : "重新加载"

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-6 text-foreground">
      <div className="flex max-w-sm flex-col items-center gap-4 text-center">
        <h1 className="text-base font-semibold">{title}</h1>
        <p className="text-sm text-muted-foreground">{description}</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="inline-flex h-9 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
        >
          {retryLabel}
        </button>
      </div>
    </div>
  )
}

class RootErrorBoundary extends Component<{ children: ReactNode }, { error: unknown }> {
  state: { error: unknown } = { error: null }
  static getDerivedStateFromError(error: unknown) { return { error } }
  render() {
    if (this.state.error !== null) return <BootFallbackView error={this.state.error} />
    return this.props.children
  }
}

function renderBootFallback(error: unknown) {
  const container = document.getElementById("root")
  if (!container) return
  createRoot(container).render(<BootFallbackView error={error} />)
}

async function boot() {
  try {
    await loadLocale()
    const [{ default: App }, { DraftGuardProvider }, { ThemeProvider }, { QueryProvider }] = await Promise.all([
      import("./App.tsx"),
      import("@/components/draft-guard"),
      import("@/components/theme-provider.tsx"),
      import("@/session"),
    ])
    clearChunkReloadMarker({ resource: "boot" })
    createRoot(document.getElementById("root")!).render(
      <StrictMode>
        <RootErrorBoundary>
          <QueryProvider>
            <ThemeProvider>
              <DraftGuardProvider><App /></DraftGuardProvider>
            </ThemeProvider>
          </QueryProvider>
        </RootErrorBoundary>
      </StrictMode>
    )
  } catch (error) {
    const resource = chunkResourceFromError(error) ?? "boot"
    if (isChunkLoadError(error) && tryChunkReload({ resource })) return
    renderBootFallback(error)
  }
}

void boot()
