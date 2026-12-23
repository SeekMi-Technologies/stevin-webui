import type { Lang } from "@/i18n"
import { api } from "@/lib/api"
import type { Provider } from "@/lib/integrations"
import type { CatalogPage, InstalledMcp } from "@/lib/mcps"
import type { SkillsView } from "@/lib/skills"

export const integrationsListQuery = (lang: Lang) => ({
  queryKey: ["integrations", "list", lang] as const,
  queryFn: () => api<{ integrations: Provider[] }>(`/api/integrations?lang=${lang}`),
})

export const integrationQuery = (id: string, lang: Lang) => ({
  queryKey: ["integrations", "one", id, lang] as const,
  queryFn: () => api<Provider>(`/api/integrations/${encodeURIComponent(id)}?lang=${lang}`),
})

export const skillsListQuery = (lang: string) => ({
  queryKey: ["skills", "list", lang] as const,
  queryFn: () => api<SkillsView>(`/api/skills?lang=${lang}`),
})

export const mcpsInstalledQuery = {
  queryKey: ["mcps", "installed"] as const,
  queryFn: () => api<{ resources: InstalledMcp[] }>("/api/resources"),
}

export const mcpsCatalogQuery = (source: "curated" | "custom") => ({
  queryKey: ["mcps", "catalog", source] as const,
  queryFn: () => api<CatalogPage>(`/api/resources/catalog?source=${source}`),
})
