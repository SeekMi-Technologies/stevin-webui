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

// One page of the library, filtered, searched and ordered by core. `facets` count what each
// menu choice would show, whatever is chosen in that menu now.
export type LibraryPage = {
  artifacts: Listed[]; total: number; page: number; limit: number
  facets: { kinds: { transcript: number; file: number }; owners: { id: string; name: string; count: number }[]; owners_more?: boolean }
}
export type LibraryAsk = { page: number; limit: number; q: string; sort: string; kind: string; owner: string }
export const LIBRARY_PAGE_SIZE = 12
export const libraryPageQuery = (ask: LibraryAsk) => ({
  queryKey: ["library", "list", ask] as const,
  queryFn: () => {
    const params = new URLSearchParams({ limit: String(ask.limit), page: String(ask.page), sort: ask.sort })
    for (const name of ["q", "kind", "owner"] as const) if (ask[name]) params.set(name, ask[name])
    return api<LibraryPage>(`/api/artifacts?${params}`)
  },
})
// The list as it opens: its first page, nothing chosen.
export const libraryListQuery = libraryPageQuery({ page: 1, limit: LIBRARY_PAGE_SIZE, q: "", sort: "newest", kind: "", owner: "" })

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
