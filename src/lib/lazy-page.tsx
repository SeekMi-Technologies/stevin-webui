// A page in its own chunk, read when first opened. A chunk that will not load (no network, or
// a release that replaced the files while this tab stayed open) shows the load error; its 重试
// reloads the tab, which fetches the current build.
import * as React from "react"

import { LoadError } from "@/components/page-table"
import { tr } from "@/i18n"

export function lazyPage<P extends object>(load: () => Promise<React.ComponentType<P>>) {
  return React.lazy(async () => {
    try {
      return { default: await load() }
    } catch (error) {
      const Failed = () => <LoadError title={tr("这一页没能加载")} error={error} retry={() => location.reload()} />
      return { default: Failed as React.ComponentType<P> }
    }
  })
}
