// Permission dependency rules and cascading resolver for the permissions matrix.
// Pure and schema-driven: only applies to permissions present in the active matrix,
// and honors optional backend `requires` metadata when core starts sending it.

export type PermissionRowLike = {
  id: string
  label: string
  choices: readonly string[]
  v: Record<string, string>
  requires?: readonly string[]
}

export const DEFAULT_PERMISSION_REQUIRES: Record<string, readonly string[]> = {
  "integrations:write": ["integrations:read"],
  "tools:write": ["tools:read"],
  "skills:write": ["skills:read"],
  "tasks:write": ["tasks:read"],
  "tasks:approve": ["tasks:read"],
  "data:write": ["data:read"],
  "data:delete": ["data:read"],
  "artifacts:publish": ["artifacts:read"],
  "people:accounts": ["people:read"],
  "people:sync": ["people:read"],
  "people:whatsapp": ["people:read"],
  "users:admin": ["people:read"],
  "billing:write": ["usage:read"],
  "api_access:manage": ["api_access:read"],
  "sessions:write": ["sessions:read"],
}

const SCOPE_RANK: Record<string, number> = {
  deny: 0,
  none: 0,
  own: 1,
  allow: 1,
  all: 2,
}

function rankOf(value: string): number {
  return SCOPE_RANK[value] ?? (value === "deny" || value === "none" ? 0 : 1)
}

function offValue(choices: readonly string[]): string {
  if (choices.includes("deny")) return "deny"
  if (choices.includes("none")) return "none"
  return choices[0] ?? "deny"
}

function minEnabledValue(choices: readonly string[], targetRank: number): string {
  if (choices.includes("allow")) return "allow"
  if (targetRank >= 2 && choices.includes("all")) return "all"
  if (choices.includes("own")) return "own"
  if (choices.includes("all")) return "all"
  return choices[choices.length - 1] ?? "allow"
}

function capValueToRank(choices: readonly string[], maxRank: number): string {
  if (maxRank <= 0) return offValue(choices)
  if (choices.includes("allow")) return "allow"
  if (maxRank === 1 && choices.includes("own")) return "own"
  if (maxRank >= 2 && choices.includes("all")) return "all"
  return offValue(choices)
}

export function buildRequiresMap(
  rows: readonly PermissionRowLike[],
  fallback: Record<string, readonly string[]> = DEFAULT_PERMISSION_REQUIRES
): Record<string, string[]> {
  const present = new Set(rows.map((r) => r.id))
  const out: Record<string, string[]> = {}
  for (const row of rows) {
    const raw = row.requires ?? fallback[row.id] ?? []
    const valid = raw.filter((id) => id !== row.id && present.has(id))
    if (valid.length) out[row.id] = valid
  }
  return out
}

export type PermissionChangeResult = {
  updates: Record<string, string>
  autoEnabled: string[]
  autoAdjusted: string[]
}

export function resolvePermissionChange(
  rows: readonly PermissionRowLike[],
  role: string,
  rowId: string,
  nextValue: string,
  requiresMap: Record<string, readonly string[]> = buildRequiresMap(rows)
): PermissionChangeResult {
  const byId = new Map(rows.map((r) => [r.id, r]))
  const target = byId.get(rowId)
  if (!target) return { updates: {}, autoEnabled: [], autoAdjusted: [] }

  const values = new Map<string, string>(rows.map((r) => [r.id, r.v[role]]))
  const prevValue = values.get(rowId) ?? offValue(target.choices)
  if (prevValue === nextValue) return { updates: {}, autoEnabled: [], autoAdjusted: [] }

  values.set(rowId, nextValue)
  const updates: Record<string, string> = { [rowId]: nextValue }
  const autoEnabled: string[] = []
  const autoAdjusted: string[] = []

  const dependentsOf = new Map<string, string[]>()
  for (const [dep, reqs] of Object.entries(requiresMap)) {
    for (const req of reqs) {
      const list = dependentsOf.get(req) ?? []
      list.push(dep)
      dependentsOf.set(req, list)
    }
  }

  const nextRank = rankOf(nextValue)
  const prevRank = rankOf(prevValue)

  // Enabling or raising a permission: ensure prerequisites are enabled to at least the needed level.
  if (nextRank > prevRank) {
    const queue = [rowId]
    while (queue.length) {
      const currentId = queue.shift()!
      const currentRank = rankOf(values.get(currentId) ?? "deny")
      for (const reqId of requiresMap[currentId] ?? []) {
        const reqRow = byId.get(reqId)
        if (!reqRow) continue
        const reqCur = values.get(reqId) ?? offValue(reqRow.choices)
        const reqRank = rankOf(reqCur)
        const neededRank = currentRank >= 2 && reqRow.choices.includes("all") ? 2 : 1
        if (reqRank < neededRank) {
          const raised = minEnabledValue(reqRow.choices, neededRank)
          if (raised !== reqCur) {
            values.set(reqId, raised)
            updates[reqId] = raised
            if (!autoEnabled.includes(reqId)) autoEnabled.push(reqId)
            queue.push(reqId)
          }
        }
      }
    }
  }

  // Disabling or lowering a prerequisite: cascade down to dependent permissions.
  if (nextRank < prevRank) {
    const queue = [rowId]
    while (queue.length) {
      const currentId = queue.shift()!
      const currentRank = rankOf(values.get(currentId) ?? "deny")
      for (const depId of dependentsOf.get(currentId) ?? []) {
        const depRow = byId.get(depId)
        if (!depRow) continue
        const depCur = values.get(depId) ?? offValue(depRow.choices)
        const depRank = rankOf(depCur)
        if (depRank > currentRank) {
          const capped = capValueToRank(depRow.choices, currentRank)
          if (capped !== depCur) {
            values.set(depId, capped)
            updates[depId] = capped
            if (!autoAdjusted.includes(depId)) autoAdjusted.push(depId)
            queue.push(depId)
          }
        }
      }
    }
  }

  return { updates, autoEnabled, autoAdjusted }
}
