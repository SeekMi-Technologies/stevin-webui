import { ApiError } from "@/lib/api"
import { mcpConfirmationMode } from "@/lib/mcps"
import type { CatalogEntry, CatalogPage, ConfirmationMode, InstalledMcp, McpDetail, McpTool } from "@/lib/mcps"
import { mcpCatalog, mcpInstalled, demoMcpTools, type DemoMcp } from "../data"
import { at, notFound, type Handler } from "./http"

type Kept = Omit<McpDetail, "enabled_count" | "tool_groups">
const toolsOf = (id: string, enabled: number): McpTool[] => (demoMcpTools[id] ?? []).map((t, i) => ({
  name: t.name, label: t.label, description: t.desc, access: `data:${t.access}`, confirm: "", enabled: i < enabled,
}))
function keep(m: Omit<DemoMcp, "source" | "enabled" | "connected">, source: string, from?: DemoMcp): Kept {
  const connected = from?.connected ?? false
  return {
    resource_id: m.id, installed: !!from, title: m.name, summary: m.desc, source, homepage: m.homepage ?? "", logo: "", logo_alt: m.name, transport: "http",
    status: !from ? "not_installed" : connected ? "ready" : "pending_auth", detail: "", refreshed_at: connected ? at(1, "10:20") : null,
    tools: toolsOf(m.id, from?.enabled ?? m.tools), confirmation_mode: mcpConfirmationMode(undefined), needs_credential: m.needs_credential ?? false, credential: from?.credential ?? "",
    auth: m.auth ? { scheme: m.auth.fields.length ? "bearer" : "oauth", managed: false, guide_url: m.auth.guide_url ?? "", fields: m.auth.fields.map((f) => ({ description: "", required: true, secret: true, ...f, stage: f.stage ?? "account" })) } : null,
    dcr: "", headers: [], connected, claims: [],
  }
}

const kept: Kept[] = [
  ...mcpInstalled.map((m) => keep(m, m.source, m)),
  ...mcpCatalog.filter((m) => !mcpInstalled.some((x) => x.id === m.id)).map((m) => keep(m, "curated")),
]

export const installedMcps = (): InstalledMcp[] => kept.filter((m) => m.installed).map((m) => ({
  resource_id: m.resource_id, title: m.title, source: m.source, status: m.status, detail: m.detail, revision: "1", connected: m.connected,
}))
const entryOf = (m: Kept): CatalogEntry => ({
  resource_id: m.resource_id, kind: "mcp", name: m.resource_id, title: m.title, summary: m.summary, source: m.source, publisher: "", homepage: m.homepage, logo: "", logo_alt: m.logo_alt, tags: [], status: m.status,
})
const detailOf = (m: Kept): McpDetail => ({
  ...m, enabled_count: m.tools.filter((t) => t.enabled).length,
  tool_groups: ["data:read", "data:write", "data:delete"].map((access) => ({ access, tools: m.tools.filter((t) => t.access === access) })).filter((g) => g.tools.length),
})
const connect = (m: Kept, credential: string) => Object.assign(m, { connected: true, status: "ready", detail: "", credential, refreshed_at: new Date().toISOString() })
const install = (m: Kept) => {
  Object.assign(m, { installed: true, status: "pending_auth", connected: false })
  if (!m.needs_credential) connect(m, "")
}

export const mcpsApi: Handler = (method, [area, id, verb], query, body) => {
  if (area !== "resources") return undefined
  if (!id) {
    if (method === "GET") return { resources: installedMcps() }
    install(kept.find((m) => m.resource_id === body.resource_id) ?? notFound())
    return {}
  }
  if (id === "catalog") {
    const q = (query.get("q") ?? "").toLowerCase()
    const entries = kept.filter((m) => m.source === query.get("source") && `${m.title} ${m.summary}`.toLowerCase().includes(q)).map(entryOf)
    return { entries, next_cursor: "", errors: [] } satisfies CatalogPage
  }
  if (id === "custom") {
    if (method === "DELETE") { kept.splice(kept.findIndex((m) => m.resource_id === verb), 1); return {} }
    const name = String(body.name)
    if (kept.some((m) => m.resource_id === name)) throw new ApiError(409, "This name is already in use.")
    const added = keep({ id: name, name, tools: 0, desc: String(body.summary || body.url), homepage: String(body.url) }, "custom")
    install(added)
    kept.push(added)
    return { resource_id: name }
  }
  const m = kept.find((x) => x.resource_id === id) ?? notFound()
  if (method === "DELETE") { Object.assign(m, { installed: false, connected: false, status: "not_installed", credential: "" }); return { removed: true } }
  if (verb === "connect") {
    if (method === "POST") {
      if (m.status === "disabled") throw new ApiError(409, "Enable this MCP before connecting.")
      connect(m, "siyuan@kuei.ai")
    }
    return { state: "connected", url: null, detail: null }
  }
  if (verb === "disable") { m.status = "disabled"; return { status: m.status } }
  if (verb === "enable") { m.status = m.connected ? "ready" : "pending_auth"; return { status: m.status } }
  if (verb === "test") { m.refreshed_at = new Date().toISOString(); return { detail: "", changes: { added: 0, changed: 0, removed: 0 } } }
  if (verb === "tools") {
    const tools = body.tools as Record<string, boolean> | undefined
    if (tools) m.tools = m.tools.map((t) => ({ ...t, enabled: tools[t.name] ?? t.enabled }))
    if (body.confirmation_mode) m.confirmation_mode = body.confirmation_mode as ConfirmationMode
    return {}
  }
  return detailOf(m)
}
