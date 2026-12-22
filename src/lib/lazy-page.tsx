// A page in its own chunk, read when first opened. When a release replaces old hashed chunks
// while this tab stayed open, reload once automatically instead of showing a misleading
// "cannot reach server" error; if offline or reload already ran recently, fall back to retry UI.
// Background preloads never trigger a page reload: failures are silently noted and retried on navigation.
import * as React from "react"

import { LoadError } from "@/components/list-states"
import {
  chunkResourceFromError,
  clearChunkReloadMarker,
  enterActiveNavigationLoad,
  enterBackgroundPreload,
  isChunkLoadError,
  tryChunkReload,
} from "@/lib/chunk-reload"
import { runBoundedQueue, shouldIdlePrefetch } from "@/lib/prefetch-policy"
import { tr } from "@/i18n"

export type LazyPageOptions = {
  /**
   * "idle" warms this page in the background after login when the browser is idle and the network
   * is not constrained. "intent" (default) only loads on explicit hover/focus or navigation.
   */
  preload?: "idle" | "intent"
}

export type LazyPageComponent<P extends object> = React.ComponentType<P> & {
  preload: () => Promise<void>
}

const idlePreloaders: (() => Promise<void>)[] = []
let nextPageId = 0

// Once the user is signed in and the browser is idle, warm only high-frequency pages registered
// with `preload: "idle"`, with bounded concurrency and respect for Save-Data / slow networks.
export function preloadPages() {
  if (!shouldIdlePrefetch()) return
  const queue = idlePreloaders.splice(0)
  if (!queue.length) return
  const run = () => {
    if (!shouldIdlePrefetch()) return
    void runBoundedQueue(queue, 2)
  }
  if ("requestIdleCallback" in window) window.requestIdleCallback(run, { timeout: 4000 })
  else setTimeout(run, 2000)
}

export function lazyPage<P extends object>(
  load: () => Promise<React.ComponentType<P>>,
  options: LazyPageOptions = {},
): LazyPageComponent<P> {
  const pageKey = `lazy-page-${++nextPageId}`
  let Ready: React.ComponentType<P> | undefined
  let warming: Promise<void> | undefined
  let failedResource: string | undefined

  const warm = async () => {
    if (Ready) return
    if (warming) return warming
    warming = (async () => {
      const leave = enterBackgroundPreload()
      try {
        Ready = await load()
      } catch {
        // Background preload failure: keep silent and retry when the user actually navigates here.
      } finally {
        leave()
        warming = undefined
      }
    })()
    return warming
  }

  if (options.preload === "idle") {
    idlePreloaders.push(warm)
  }

  const Lazy = React.lazy(async () => {
    if (Ready) return { default: Ready }
    const leave = enterActiveNavigationLoad()
    try {
      const page = await load()
      Ready = page
      clearChunkReloadMarker({ resource: failedResource ?? pageKey })
      failedResource = undefined
      return { default: page }
    } catch (error) {
      const chunkError = isChunkLoadError(error)
      const resource = chunkResourceFromError(error) ?? pageKey
      failedResource = resource
      if (chunkError && tryChunkReload({ resource })) {
        // Hold Suspense on its skeleton while the browser reloads into the new build.
        return await new Promise<never>(() => {})
      }
      const description = chunkError && navigator.onLine !== false ? tr("检测到新版本，请刷新页面后重试。") : undefined
      const Failed = () => <LoadError title={tr("页面加载失败")} description={description} error={error} retry={() => location.reload()} />
      return { default: Failed as React.ComponentType<P> }
    } finally {
      leave()
    }
  })

  // A page whose code is already here renders as itself: through React.lazy it would still show
  // the fallback once, and React holds a shown fallback for 300ms. Chosen once per mount, so a
  // page never changes type (and loses its state) when its code arrives.
  const Page = function Page(props: P) {
    const [Now] = React.useState<React.ComponentType<P>>(() => Ready ?? (Lazy as unknown as React.ComponentType<P>))
    return <Now {...props} />
  } as LazyPageComponent<P>
  Page.preload = warm
  return Page
}
