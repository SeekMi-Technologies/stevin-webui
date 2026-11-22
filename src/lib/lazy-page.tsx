// A page in its own chunk, read when first opened. A chunk that will not load (no network, or
// a release that replaced the files while this tab stayed open) shows the load error; its 重试
// reloads the tab, which fetches the current build.
import * as React from "react"

import { LoadError } from "@/components/page-table"
import { tr } from "@/i18n"

const loaders: (() => Promise<unknown>)[] = []

// Once the first page is up and the browser is idle, the other pages' chunks are read too, so
// moving to one shows it at once rather than a skeleton while its code arrives.
export function preloadPages() {
  const run = () => { for (const load of loaders.splice(0)) load().catch(() => {}) }
  if ("requestIdleCallback" in window) window.requestIdleCallback(run, { timeout: 4000 })
  else setTimeout(run, 2000)
}

export function lazyPage<P extends object>(load: () => Promise<React.ComponentType<P>>) {
  let Ready: React.ComponentType<P> | undefined
  const read = () => load().then((page) => (Ready = page))
  loaders.push(read)
  const Lazy = React.lazy(async () => {
    try {
      return { default: Ready ?? await read() }
    } catch (error) {
      const Failed = () => <LoadError title={tr("这一页没能加载")} error={error} retry={() => location.reload()} />
      return { default: Failed as React.ComponentType<P> }
    }
  })
  // A page whose code is already here renders as itself: through React.lazy it would still show
  // the fallback once, and React holds a shown fallback for 300ms. Chosen once per mount, so a
  // page never changes type (and loses its state) when its code arrives.
  return function Page(props: P) {
    const [Now] = React.useState<React.ComponentType<P>>(() => Ready ?? (Lazy as unknown as React.ComponentType<P>))
    return <Now {...props} />
  }
}
