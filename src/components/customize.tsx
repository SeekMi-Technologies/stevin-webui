// The Customize navigation and shared live counts for the three list pages.
import { useQueries } from "@tanstack/react-query"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { navigate, pathOf } from "@/lib/router"
import { integrations, mcpCatalog, mcpInstalled, skills } from "@/data"
import { integrationsListQuery, mcpsCatalogQuery, mcpsInstalledQuery, skillsListQuery } from "@/lib/customize-queries"
import { lang, tr } from "@/i18n"

export const CUSTOMIZE = [
  { id: "integrations", label: tr("插件") },
  { id: "skills", label: tr("技能") },
  { id: "mcps", label: tr("MCP|列表") },
] as const
export const CUSTOMIZE_IDS: string[] = CUSTOMIZE.map((c) => c.id)

export type CustomizeCounts = Partial<Record<(typeof CUSTOMIZE)[number]["id"], number>>

export function demoCustomizeCounts(current: (typeof CUSTOMIZE)[number]["id"], currentCount: number): CustomizeCounts {
  const installedIds = new Set(mcpInstalled.map((item) => item.id))
  return {
    integrations: current === "integrations" ? currentCount : integrations.length,
    skills: current === "skills" ? currentCount : skills.length,
    mcps: current === "mcps" ? currentCount : mcpInstalled.length + mcpCatalog.filter((item) => !installedIds.has(item.id)).length,
  }
}

export function useCustomizeCounts(): { counts: CustomizeCounts; loading: boolean } {
  const [plugins, skillsQuery, installed, curated, custom] = useQueries({
    queries: [integrationsListQuery(lang), skillsListQuery(lang), mcpsInstalledQuery, mcpsCatalogQuery("curated"), mcpsCatalogQuery("custom")],
  })
  const loading = [plugins, skillsQuery, installed, curated, custom].some((query) => query.isPending)
  const installedIds = new Set((installed.data?.resources ?? []).map((item) => item.resource_id))
  const known = new Map([...(curated.data?.entries ?? []), ...(custom.data?.entries ?? [])].map((entry) => [entry.resource_id, entry]))
  const availableCount = [...known.values()].filter((entry) => !installedIds.has(entry.resource_id) && entry.status === "not_installed").length
  return {
    loading,
    counts: {
      integrations: plugins.data?.integrations.length,
      skills: skillsQuery.data ? skillsQuery.data.team.length + skillsQuery.data.mine.length + (skillsQuery.data.others?.length ?? 0) : undefined,
      mcps: installed.data && curated.data && custom.data ? installed.data.resources.length + availableCount : undefined,
    },
  }
}

export function CustomizeNav({ current, counts, loading = false }: { current: (typeof CUSTOMIZE)[number]["id"]; counts?: CustomizeCounts; loading?: boolean }) {
  return (
    <Tabs value={current} onValueChange={(id) => navigate(pathOf(id))}>
      <TabsList aria-label={tr("自定义|页面")}>
      {CUSTOMIZE.map((c) => (
        <TabsTrigger key={c.id} value={c.id} aria-controls={undefined} className="gap-1.5 px-3">
          {c.label}{!loading && counts?.[c.id] !== undefined && <span className="text-muted-foreground tabular-nums">{counts[c.id]}</span>}
        </TabsTrigger>
      ))}
      </TabsList>
    </Tabs>
  )
}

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
