// The lists the sidebar asks for ahead of a click (App's warm), shared with the pages that read them.
import { api } from "@/lib/api"
import type { CoreAutomation, ModelAccess } from "@/lib/automations"
import type { Listed } from "@/pages/library-live"

export const automationsListQuery = {
  queryKey: ["automations", "list"] as const,
  queryFn: () => api<{ automations: CoreAutomation[]; github_app_events?: string[] } & ModelAccess>("/api/automations"),
}

export const libraryListQuery = {
  queryKey: ["library"] as const,
  queryFn: () => api<{ artifacts: Listed[]; total: number }>("/api/artifacts"),
}
