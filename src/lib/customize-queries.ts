import { api } from "@/lib/api"
import type { Provider } from "@/lib/integrations"
import type { CatalogPage, InstalledMcp } from "@/lib/mcps"
import type { SkillsView } from "@/lib/skills"

export const integrationsListQuery = {
  queryKey: ["integrations", "list"] as const,
  queryFn: () => api<{ integrations: Provider[] }>("/api/integrations"),
}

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
