// A page's own bits in the shell's top bar: `title` sits right after the page title (a status,
// a timer), `actions` at the right end. The shell renders two empty slots and hands each one to
// `topBarSlot` through a ref; a page fills them through a portal, so the bar stays one row for
// every page. The slots live in a tiny store, so a page re-renders when its slot appears.
import * as React from "react"
import { createPortal } from "react-dom"

export const TOP_BAR_SLOT = { title: "top-bar-title", actions: "top-bar-actions" } as const
type Slot = keyof typeof TOP_BAR_SLOT

const slots: Record<Slot, HTMLElement | null> = { title: null, actions: null }
const listeners = new Set<() => void>()
const subscribe = (on: () => void) => { listeners.add(on); return () => { listeners.delete(on) } }

// The shell's ref for a slot's element: one stable callback per slot, so a re-render of the
// shell never detaches and re-attaches it (which would remount what the page put there).
const set = (slot: Slot) => (el: HTMLElement | null) => {
  if (slots[slot] === el) return
  slots[slot] = el
  listeners.forEach((on) => on())
}
const refs = { title: set("title"), actions: set("actions") }
export const topBarSlot = (slot: Slot) => refs[slot]

export function TopBar({ slot, children }: { slot: Slot; children: React.ReactNode }) {
  const el = React.useSyncExternalStore(subscribe, () => slots[slot], () => null)
  return el ? createPortal(children, el) : null
}
