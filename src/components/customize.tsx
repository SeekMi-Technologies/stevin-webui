import { tr } from "@/i18n"

export const EXPLORE_LABEL = tr("探索")

export const CUSTOMIZE = [
  { id: "integrations", label: tr("插件") },
  { id: "skills", label: tr("技能") },
  { id: "mcps", label: tr("MCP|列表") },
] as const
export const CUSTOMIZE_IDS: string[] = CUSTOMIZE.map((c) => c.id)

export function scrollToAvailable() {
  requestAnimationFrame(() => document.getElementById("available")?.scrollIntoView({ behavior: "smooth", block: "start" }))
}

export function scrollToAvailableWhenReady() {
  const deadline = performance.now() + 2000
  const scroll = () => {
    const available = document.getElementById("available")
    if (available) {
      available.scrollIntoView({ behavior: "smooth", block: "start" })
    } else if (performance.now() < deadline) {
      requestAnimationFrame(scroll)
    }
  }
  requestAnimationFrame(scroll)
}
