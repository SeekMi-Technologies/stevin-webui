import type { CorePerson, PeopleView } from "@/lib/people"
import { ROLES } from "@/lib/domain-labels"
import { people } from "../data"
import type { Handler } from "./http"

// Enough of the directory for the pages that turn a person's id into a name.
export const peopleApi: Handler = (method, [area, ...rest]) => {
  if (area !== "people" || rest.length || method !== "GET") return undefined
  const rows = people.map((p): CorePerson => ({
    id: p.email, open_id: null, name: p.name, role: p.role, owner: p.role === "owner", identities: [],
    email: p.email, email_verified: true, account: p.account === "invited" ? "active" : p.account,
  }))
  const account = rows.filter((p) => p.account !== "none").length
  return {
    people: rows, with_accounts: true, can_wa: false, owner_reachable: true, own_id: rows[0].id, can_claim: false,
    counts: { all: rows.length, account, roster: rows.length - account }, can_edit: true, can_sync: false, roles: ROLES,
  } satisfies PeopleView
}
