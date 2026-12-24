import { tr } from "@/i18n"
import type { FeatureRow, Provider } from "@/lib/integrations"
import { integrations, people, type Integration } from "../data"
import { notFound, type Handler } from "./http"

const CAPS: Record<string, [string, string][]> = {
  feishu: [[tr("收发消息"), tr("在群聊和单聊里接收请求、回复结果")], [tr("读取日程"), tr("查看忙闲和会议安排")], [tr("管理日程"), tr("创建和改期会议")], [tr("读写云文档"), tr("读取和创建文档、表格")], [tr("管理多维表格"), tr("读写记录和字段")], [tr("创建任务"), tr("建任务并指派给成员")], [tr("识别团队成员"), tr("按姓名找到同事")], [tr("回顾未读消息"), tr("汇总群里的未读")], [tr("上传文件"), tr("把生成的文件发到会话")]],
  langfuse: [[tr("读取运行记录"), tr("trace 和 observation")], [tr("写入评估分数"), tr("给运行打分")]],
}
const FORM: Record<string, string[]> = { feishu: ["app_id", "app_secret"], lark: ["app_id", "app_secret"], langfuse: ["host", "public_key", "secret_key"] }
const GITHUB_TOOLS = ["GITHUB_GET_A_REPOSITORY", "GITHUB_LIST_COMMITS", "GITHUB_CREATE_AN_ISSUE", "GITHUB_ADD_LABELS_TO_AN_ISSUE", "GITHUB_CREATE_AN_ISSUE_COMMENT", "GITHUB_GET_A_PULL_REQUEST", "GITHUB_CREATE_A_REVIEW", "GITHUB_LIST_WORKFLOW_RUNS"]
const defaults = () => GITHUB_TOOLS.map((slug, i) => ({ slug, description: "", enabled: i < 6 }))
let githubTools = defaults()
let githubSource: "custom" | "default" = "default"

const capsOf = (i: Integration): FeatureRow[] => (CAPS[i.id === "lark" ? "feishu" : i.id] ?? []).map(([title, enables], n, all) => {
  const missing = i.status === "error" && n === all.length - 1
  return { key: `${i.id}-${n}`, title, enables, scopes: [], missing: [], state: missing ? "missing" : "granted", detail: "", grant_url: null }
})
const infoOf = (i: Integration): Record<string, string> => i.id === "github"
  ? { account: "kuei", account_type: "Organization", repository_selection: "selected", repo_count: "3", installation_id: "51234567", installed_by: people[0].email }
  : i.appId ? { [i.id === "langfuse" ? "public_key" : "app_id"]: i.appId } : {}

const kept: Provider[] = integrations.map((i) => {
  const channel = i.icon === "message"
  const connected = i.status !== "off"
  const github = i.id === "github"
  return {
    id: i.id, title: i.name, logo: i.logo ?? null, description: i.desc, kind: channel ? "channel" : "toolkit", connectable: true, private_connect: github, mcp: null,
    disconnectable: i.icon !== "code", link_mode: "click", has_tool_catalog: github, tool_choice: null, form: FORM[i.id] ?? null, form_defaults: null, settings_form: null, settings_values: {},
    app_link_url: null, owns_row: true, blocked_by: i.id === "lark" ? "feishu" : null, connected, status: connected ? "connected" : "", running: channel && connected, info: connected ? infoOf(i) : {},
    publish: null, sso: null, session: i.issue ? { provider: i.id, state: "error", url: null, detail: i.issue.summary } : null, default_repo: null,
    permissions: CAPS[i.id === "lark" ? "feishu" : i.id] ? capsOf(i) : null, grant_all_urls: [],
  }
})
const find = (id: string) => kept.find((p) => p.id === id)
// 飞书 and Lark share one slot: connecting either blocks the other.
const block = () => { for (const [id, other] of [["feishu", "lark"], ["lark", "feishu"]]) find(id)!.blocked_by = find(other)!.connected ? other : null }

export const integrationsApi: Handler = (method, [area, id, sub], _query, body) => {
  if (area === "integrations") return id ? find(id) ?? notFound() : { integrations: kept }
  const p = find(area)
  if (!p) return undefined
  if (id === "connect") {
    const source = integrations.find((i) => i.id === p.id)!
    Object.assign(p, { connected: true, status: "connected", running: p.kind === "channel", session: null, info: infoOf({ ...source, appId: (body.app_id as string) || source.appId }) })
    p.permissions = p.permissions && capsOf({ ...source, status: "connected" })
    const sibling = p.id === "feishu" ? find("lark") : p.id === "lark" ? find("feishu") : undefined
    if (sibling?.status === "disconnected") sibling.status = ""
    block()
    return { provider: p.id, state: "done", url: null, detail: null }
  }
  if (id === "disconnect") {
    const status = p.connected || p.status === "disconnected" ? "disconnected" : ""
    Object.assign(p, { connected: false, status, running: false, session: null, info: {} })
    block()
    return {}
  }
  if (id === "permissions" && sub === "probe") return {}
  if (id === "tools") {
    if (method === "PUT") {
      const chosen = body.tools as string[] | null
      githubTools = chosen ? githubTools.map((t) => ({ ...t, enabled: chosen.includes(t.slug) })) : defaults()
      githubSource = chosen ? "custom" : "default"
    }
    return { provider: p.id, source: githubSource, tools: githubTools }
  }
  return undefined
}
