// A page's own bits in the shell's top bar: `title` sits right after the page title (a status,
// a timer), `actions` at the right end, before the page's action button. The shell renders two
// empty slots; a page fills them through a portal, so the bar stays one row for every page.
import * as React from "react"
import { createPortal } from "react-dom"

export const TOP_BAR_SLOT = { title: "top-bar-title", actions: "top-bar-actions" } as const

export function TopBar({ slot, children }: { slot: keyof typeof TOP_BAR_SLOT; children: React.ReactNode }) {
  const [el, setEl] = React.useState<HTMLElement | null>(null)
  React.useEffect(() => { setEl(document.getElementById(TOP_BAR_SLOT[slot])) }, [slot])
  return el ? createPortal(children, el) : null
}
