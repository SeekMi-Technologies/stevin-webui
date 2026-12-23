// GET /api/people (core console/routers/people.py _people_view) and its row shape.
import { useQuery } from "@tanstack/react-query"
import type { Role } from "@/lib/domain-labels"
import { api } from "@/lib/api"

export type CorePerson = {
  id: string
  open_id: string | null
  name: string
  role: string
  owner: boolean
  identities: { provider: string; kind: string; id: string }[]
  wa?: string[]
  // Only with people:accounts.
  email?: string | null
  email_verified?: boolean
  account?: "none" | "active" | "disabled"
  created?: string
  // Only on a page core sectioned (?limit=): which of the list's sections the row is in.
  section?: PeopleSection
}
export type PeopleSection = "invited" | "active" | "none" | "disabled" | "all"

export type PeopleView = {
  people: CorePerson[]
  with_accounts: boolean
  can_wa: boolean
  owner_reachable: boolean
  own_id: string | null
  can_claim: boolean
  counts: { all: number; account: number; roster: number }
  can_edit: boolean
  can_sync: boolean
  roles: Role[]
  // With ?limit=: one page, in section order, and what each filter choice would show.
  total?: number
  page?: number
  limit?: number
  facets?: {
    roles: Partial<Record<Role, number>>
    channels: { linked: number; unlinked: number }
    sections: Partial<Record<PeopleSection, number>>
  }
}
export const PEOPLE_PAGE_SIZE = 20

export type Invited = { id: string; email: string; email_sent: boolean; readdressed: boolean }

// Other pages get a person id from core (a skill's owner, who installed an app). This turns it
// into the member's name; without people access it falls back to a short id, never the full one.
export function usePersonName(): (id: string) => string {
  const view = useQuery({ queryKey: ["people"], queryFn: () => api<PeopleView>("/api/people"), staleTime: 60_000, retry: false })
  return (id) => view.data?.people.find((p) => p.id === id)?.name || (/^[0-9a-f]{32}$/.test(id) ? id.slice(0, 8) : id)
}

export function useSlackUserName(): (id: string) => string | undefined {
  const view = useQuery({ queryKey: ["people"], queryFn: () => api<PeopleView>("/api/people"), staleTime: 60_000, retry: false })
  return (id) => view.data?.people.find((p) => p.identities.some((identity) => identity.provider === "slack" && identity.id === id))?.name
}
