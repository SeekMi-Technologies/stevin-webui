// GET /api/people (core console/routers/people.py _people_view) and its row shape.
import type { Role } from "@/data"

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
