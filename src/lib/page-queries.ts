// The lists the sidebar asks for ahead of a click (App's warm), shared with the pages that read them.
import { api } from "@/lib/api"
import type { CoreAutomation, ModelAccess } from "@/lib/automations"
import type { Listed } from "@/lib/library"
import type { CallRow } from "@/components/live-history"
import type { LiveConfig } from "@/pages/live-call"

export const automationsListQuery = {
  queryKey: ["automations", "list"] as const,
  queryFn: () => api<{ automations: CoreAutomation[]; github_app_events?: string[] } & ModelAccess>("/api/automations"),
}

export const libraryListQuery = {
  queryKey: ["library"] as const,
  queryFn: () => api<{ artifacts: Listed[]; total: number }>("/api/artifacts"),
}

export const liveConfigQuery = {
  queryKey: ["live", "config"] as const,
  queryFn: () => api<LiveConfig>("/api/live/config"),
  staleTime: 300_000,
}

export const liveCallsQuery = {
  queryKey: ["live", "calls"] as const,
  queryFn: () => api<{ calls: CallRow[] }>("/api/live/calls"),
  staleTime: 30_000,
}
