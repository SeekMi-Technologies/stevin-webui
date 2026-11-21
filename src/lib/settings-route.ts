import { navigate, routeOf } from "./router"

const SECTION_SLUGS = {
  account: "account",
  workspace: "workspace",
  plan: "plans",
  billing: "usage",
  appearance: "appearance",
  models: "models",
  identities: "identities",
  voice: "call",
  "voice-prompts": "voice-prompts",
} as const

export type SectionId = keyof typeof SECTION_SLUGS

export function settingsRoute(section: SectionId): string {
  return `settings/${SECTION_SLUGS[section]}`
}

export function settingsSection(route: string): SectionId | null {
  if (route === "usage") return "billing"
  if (route === "account" || route === "settings") return "account"
  if (route === "settings/voice") return "voice"
  return (Object.keys(SECTION_SLUGS) as SectionId[]).find((id) => settingsRoute(id) === route) ?? null
}

export function openSettings(section: SectionId = "account") {
  const current = routeOf(location.pathname, location.hash, location.search)
  const route = settingsRoute(section)
  if (route === current) return
  if (settingsSection(current)) navigate(route, { replace: true })
  // All sections share one entry so one Back closes settings from any section.
  else navigate(route, { state: { settingsBackground: current } })
}

export function settingsBackground(): string {
  const from = history.state?.settingsBackground
  return typeof from === "string" ? from : "activity"
}

export function closeSettings() {
  if (typeof history.state?.settingsBackground === "string") history.back()
  else navigate("activity", { replace: true })
}
