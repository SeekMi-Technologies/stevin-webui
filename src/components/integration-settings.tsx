// What a connected plugin may do: granted scopes, settings, default repository and tools.
import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { ArrowUpRight, RefreshCw, RotateCw, Search, X } from "lucide-react"
import { toast } from "@/lib/toast"
import { InfoPanel, Panel, PanelRow, Section } from "@/components/detail"
import { IconTip } from "@/components/list-toolbar"
import { InlineEmpty } from "@/components/list-states"
import { StatusBadge } from "@/components/status"
import { Button } from "@/components/ui/button"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { cn } from "@/lib/utils"
import { lang, tr } from "@/i18n"
import { api, errorText } from "@/lib/api"
import { type Provider } from "@/lib/integrations"
import { Skeleton } from "@/components/ui/skeleton"
import { fieldOf, LIST_SEPARATOR } from "@/components/integration-shared"

// Core names a channel's capabilities in English only; its own Chinese for the ones it ships.
const CAPABILITY: Record<string, [string, string]> = {
  roster_sync: ["识别团队成员", "说出名字就知道是谁：“这个交给小王”不用输 ID，“这个群里都有谁”也能直接问。"],
  message_read: ["回顾未读消息", "问一句你离开期间群里聊了什么，直接拿到速览，不用自己往上翻。"],
  slash_panel: ["命令菜单", "在对话里输入 /，直接选一个对话命令（/new、/compact、/context、/undo），不用记。"],
  calendar_read: ["管理日程", "查看日程、创建会议、寻找共同空闲时间、预订会议室。"],
  tasks: ["创建并跟进任务", "创建待办、指派给谁、催办、标记完成，全部以 Stevin 自己的身份执行，不需要任何人再授权。"],
  docs_create: ["创建和查找文档", "写文档、按关键词找文档，写完立刻分享给你。"],
  wiki_manage: ["整理知识库", "把文档放进知识库：新建页面、把已有文档移进去、调整目录结构，也能读里面的任何内容。"],
  base_create: ["管理多维表格", "创建多维表格，并增删改查其中的记录和字段。"],
  base_automation: ["多维表格自动化", "把多维表格接到 Stevin：新增或修改一条记录就能触发一次运行。"],
}
export const capability = (f: { key: string; title: string; enables: string }) => (lang === "zh" && CAPABILITY[f.key]) || [f.title, f.enables]
// A channel's capabilities are the tenant's scopes, granted in its admin console: each row
// offers a grant link, never a switch. Grant URLs come from core.
export function Grants({ p, write, busy, onRecheck }: { p: Provider; write: boolean; busy: boolean; onRecheck: () => void }) {
  const rows = p.permissions ?? []
  const missing = rows.filter((f) => f.state !== "granted")
  return (
    <Section title={tr("能力")} hint={tr("{0} 项 · 只能使用已在 {1} 管理后台批准的权限", [rows.length, p.title])}
      action={write && <Button size="sm" variant="ghost" disabled={busy} onClick={onRecheck}><RefreshCw data-icon="inline-start" />{tr("重新检查授权")}</Button>}>
      <div className="flex min-w-0 flex-col gap-3">
      {p.grant_all_urls.length > 0 && (
        <InfoPanel tone="warn" title={tr("待批准权限：{0} 项", [missing.length])} body={tr("每个链接都会打开 {0} 管理后台。权限批准后立即生效。", [p.title])}
          actions={p.grant_all_urls.map((g, i) => (
            <Button key={g.url} size="sm" variant="outline" asChild><a href={g.url} target="_blank" rel="noopener">
              {p.grant_all_urls.length === 1 ? tr("一次批准全部") : g.titles.length === 1 ? tr("批准「{0}」", [g.titles[0]]) : tr("批准第 {0} 组（{1} 项）", [i + 1, g.titles.length])}<ArrowUpRight data-icon="inline-end" />
            </a></Button>
          ))} />
      )}
      <Panel role="list">
        {rows.map((f) => (
          <PanelRow key={f.key} role="listitem" className="gap-4 py-3 max-sm:flex-wrap">
            <span className="w-48 shrink-0 truncate max-sm:w-[calc(100%-3rem)]">{capability(f)[0]}</span>
            <span className="min-w-0 flex-1 truncate text-muted-foreground max-sm:order-3 max-sm:basis-full">{capability(f)[1]}</span>
            <span className="ml-auto shrink-0 max-sm:order-2">{f.state === "granted" ? <StatusBadge tone="ok">{tr("已授权")}</StatusBadge> : f.grant_url
              ? <Button size="sm" variant="outline" className="bg-background" asChild title={(f.missing.length ? f.missing : f.scopes).join(", ")}><a href={f.grant_url} target="_blank" rel="noopener">{tr("去授权")}<ArrowUpRight data-icon="inline-end" /></a></Button>
              : <StatusBadge tone="warn">{tr("待授权")}</StatusBadge>}</span>
          </PanelRow>
        ))}
      </Panel>
      </div>
    </Section>
  )
}

// Settings edited after connecting: saved by re-running connect with only these fields, which
// core merges into the row (nothing the connect stored is disturbed).
function settingsValue(key: string, raw: string) {
  const value = raw.trim()
  if (!value) return key === "url_allow_hosts"
    ? tr("未设置，不能抓取任何主机")
    : key === "pkg_allow_names"
      ? tr("未设置，每次安装都需要审批")
      : tr("未设置")
  if (key === "url_allow_hosts" && value === "*") return tr("任意 https 主机")
  return value.split(",").map((part) => part.trim()).filter(Boolean).join(LIST_SEPARATOR)
}

export function SettingsForm({ p, busy, write, onSave }: {
  p: Provider
  busy: boolean
  write: boolean
  onSave: (body: Record<string, string>, onSuccess: () => void) => void
}) {
  const [values, setValues] = React.useState(p.settings_values)
  const [editing, setEditing] = React.useState<string | null>(null)
  const [draft, setDraft] = React.useState("")
  const cancel = () => { setEditing(null); setDraft("") }
  const save = (event: React.FormEvent<HTMLFormElement>, key: string) => {
    event.preventDefault()
    if (busy || draft.trim() === (values[key] ?? "").trim()) return
    const nextValues = { ...values, [key]: draft.trim() }
    const body = Object.fromEntries(p.settings_form!.map((setting) => [setting, (nextValues[setting] ?? "").trim()]))
    onSave(body, () => { setValues(nextValues); cancel() })
  }
  return (
    <Section title={tr("设置")}>
      <Panel>
        {p.settings_form!.map((key) => {
          const value = values[key] ?? ""
          const unchanged = draft.trim() === value.trim()
          return (
            <PanelRow key={key} className="gap-3 py-2.5">
              <span className="w-32 shrink-0 text-muted-foreground">{fieldOf(key).label}</span>
              {editing === key ? (
                <form className="flex min-w-0 flex-1 flex-wrap items-center gap-2" onSubmit={(event) => save(event, key)}>
                  <Input
                    id={`s-${key}`}
                    aria-label={fieldOf(key).label}
                    placeholder={fieldOf(key).placeholder}
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    onKeyDown={(event) => { if (event.key === "Escape") { event.preventDefault(); cancel() } }}
                    autoFocus
                    className="min-w-0 flex-1 bg-background"
                  />
                  <Button type="submit" disabled={busy || unchanged}>{busy ? tr("保存中…") : tr("保存")}</Button>
                  <Button type="button" variant="ghost" onClick={cancel}>{tr("取消")}</Button>
                </form>
              ) : (
                <>
                  <span className={cn("min-w-0 flex-1 break-words", !value.trim() && "text-muted-foreground")}>{settingsValue(key, value)}</span>
                  {write && <Button size="sm" variant="outline" className="bg-background" disabled={busy} onClick={() => { setDraft(value); setEditing(key) }}>{tr("更改")}</Button>}
                </>
              )}
            </PanelRow>
          )
        })}
      </Panel>
    </Section>
  )
}

export function DefaultRepo({ p, write }: { p: Provider; write: boolean }) {
  const queries = useQueryClient()
  const current = p.default_repo!
  const [editing, setEditing] = React.useState(false)
  const [draft, setDraft] = React.useState(current.repo ?? "")
  const repos = useQuery({ queryKey: ["integrations", "repos", p.id], queryFn: () => api<{ repos: string[] | { full_name: string }[] }>(`/api/${p.id}/repos`), enabled: editing, staleTime: 60_000 })
  const names = (repos.data?.repos ?? []).map((r) => typeof r === "string" ? r : r.full_name)
  const save = useMutation({
    mutationFn: (repo: string | null) => api(`/api/${p.id}/default-repo`, { method: "PUT", body: { repo } }),
    onSuccess: () => { setEditing(false); toast.success(tr("已保存")) },
    onError: (e) => toast.error(errorText(e)),
    onSettled: () => queries.invalidateQueries({ queryKey: ["integrations"] }),
  })
  return (
    <Section title={tr("默认仓库")}>
      <Panel className="flex min-h-14 flex-wrap items-center gap-2 py-2.5">
        {editing ? <>
          <Input list={`repos-${p.id}`} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="owner/name" className="max-w-xs bg-background font-mono text-sm dark:bg-background" aria-label={tr("默认仓库")} autoFocus />
          <datalist id={`repos-${p.id}`}>{names.map((n) => <option key={n} value={n} />)}</datalist>
          <Button disabled={save.isPending || !draft.trim()} onClick={() => save.mutate(draft.trim())}>{tr("保存")}</Button>
          <Button variant="ghost" onClick={() => setEditing(false)}>{tr("取消")}</Button>
          {repos.isLoading && <span className="text-xs text-muted-foreground">{tr("正在加载仓库…")}</span>}
        </> : <>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="text-sm break-all">{current.repo || <span className="text-muted-foreground">{tr("未设置 — 助手会主动询问")}</span>}</span>
            {current.repo && <span className="text-xs text-muted-foreground">{current.source === "env" ? tr("来自环境变量") : tr("在此设置")}</span>}
          </div>
          {write && <span className="ml-auto flex gap-2">
            <Button size="sm" variant="outline" className="bg-background" onClick={() => { setDraft(current.repo ?? ""); setEditing(true) }}>{current.repo ? tr("更改") : tr("设置")}</Button>
            {current.repo && current.source !== "env" && <Button size="sm" variant="ghost" disabled={save.isPending} onClick={() => save.mutate(null)}>{tr("清除")}</Button>}
          </span>}
        </>}
      </Panel>
    </Section>
  )
}

export type ToolSurface = { provider: string; source: "custom" | "default"; tools: { slug: string; description: string; enabled: boolean }[] }
const TOOLS_SHOWN = 50
export function toolName(p: Provider, slug: string) {
  const prefix = `${p.id.toUpperCase()}_`
  const words = (slug.startsWith(prefix) ? slug.slice(prefix.length) : slug).replace(/_/g, " ").toLowerCase()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

// Which of the provider's tools Stevin may call: core's GET /api/{id}/tools is the full
// surface with the enabled set marked, PUT saves a selection ({ tools: null } is core's default).
export function Tools({ p, write }: { p: Provider; write: boolean }) {
  const queries = useQueryClient()
  const key = ["integrations", "tools", p.id]
  const load = () => api<ToolSurface>(`/api/${p.id}/tools`)
  const query = useQuery({ queryKey: key, queryFn: load, staleTime: 60_000 })
  const [draft, setDraft] = React.useState<Set<string> | null>(null)
  const [q, setQ] = React.useState("")
  const [filter, setFilter] = React.useState("on")
  // Where the tabs and the search field do not fit one line (a phone, a tablet beside the side
  // panel), the field is a 🔍 button, as a list page's; pressed, the field takes the tabs' place.
  // On a phone the tabs show the count of the chosen one only, as 活动's do.
  const COUNT = "text-muted-foreground tabular-nums @max-[24rem]:[[data-state=inactive]_&]:hidden"
  const [finding, setFinding] = React.useState(false)
  const field = React.useRef<HTMLInputElement>(null)
  const found = finding || !!q
  const unfind = () => { setQ(""); setFinding(false) }
  const save = useMutation({
    // The list may be a minute old and a save sends the whole selection, so the switches this
    // person moved are laid over what is saved now: a tool someone else just turned off stays off.
    mutationFn: async (moved: Record<string, boolean> | null) => {
      const now = moved && await queries.fetchQuery({ queryKey: key, queryFn: load, staleTime: 0 })
      const tools = now && moved ? now.tools.filter((t) => moved[t.slug] ?? t.enabled).map((t) => t.slug) : null
      return api(`/api/${p.id}/tools`, { method: "PUT", body: { tools } })
    },
    onSuccess: async () => { await queries.invalidateQueries({ queryKey: key }); setDraft(null); toast.success(tr("已保存")) },
    onError: (e) => toast.error(errorText(e)),
  })
  const all = React.useMemo(() => query.data?.tools ?? [], [query.data])
  const saved = React.useMemo(() => new Set(all.filter((t) => t.enabled).map((t) => t.slug)), [all])
  const on = draft ?? saved
  const changed = draft ? all.filter((t) => draft.has(t.slug) !== saved.has(t.slug)).length : 0
  const needle = q.trim().toLowerCase()
  // The tabs sort by what is saved, so a row stays put while it is being switched.
  const shown = all.filter((t) => (filter === "all" || (filter === "on") === saved.has(t.slug) || (!!draft && draft.has(t.slug) !== saved.has(t.slug)))
    && (!needle || t.slug.toLowerCase().includes(needle) || t.description.toLowerCase().includes(needle)))
  const toggle = (slug: string) => { const next = new Set(on); if (next.has(slug)) next.delete(slug); else next.add(slug); setDraft(next.size === saved.size && [...next].every((x) => saved.has(x)) ? null : next) }
  // GITHUB_CREATE_AN_ISSUE reads as "Create an issue"; the slug itself stays underneath.
  return (
    <div className="flex min-w-0 flex-col gap-3">
      {query.isLoading ? <Panel role="status" aria-busy="true" aria-label={tr("正在加载工具…")} className="flex flex-col gap-4 py-4">{[0, 1, 2, 3].map((i) => <div key={i} className="flex items-center gap-3"><div className="flex flex-1 flex-col gap-2"><Skeleton className="h-3.5 w-44 bg-background" /><Skeleton className="h-3 w-80 max-w-full bg-background" /></div><Skeleton className="h-5 w-9 rounded-full bg-background" /></div>)}</Panel>
        : query.isError ? <span className="text-sm text-muted-foreground">{errorText(query.error)}</span>
        : <>
          <div className="@container">
          <div className="flex flex-wrap items-center gap-2 @max-[34rem]:flex-nowrap">
            <Tabs value={filter} onValueChange={setFilter} className={cn("min-w-0", found && "@max-[34rem]:hidden")}>
              <TabsList className="max-w-full justify-start overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                <TabsTrigger value="on" aria-controls={undefined} className="gap-1.5 px-3">{tr("已启用")}<span className={COUNT}>{on.size}</span></TabsTrigger>
                <TabsTrigger value="off" aria-controls={undefined} className="gap-1.5 px-3">{tr("已停用")}<span className={COUNT}>{all.length - on.size}</span></TabsTrigger>
                <TabsTrigger value="all" aria-controls={undefined} className="gap-1.5 px-3">{tr("全部")}<span className={COUNT}>{all.length}</span></TabsTrigger>
              </TabsList>
            </Tabs>
            <IconTip label={tr("搜索工具")}>
              <Button variant="ghost" size="icon" aria-label={tr("搜索工具")} className={cn("ml-auto @[34rem]:hidden", found && "hidden")} onClick={() => { setFinding(true); setTimeout(() => field.current?.focus()) }}><Search /></Button>
            </IconTip>
            {write && query.data?.source === "custom" && !draft && <Button size="sm" variant="ghost" className="@[34rem]:ml-auto" disabled={save.isPending} onClick={() => save.mutate(null)}><RotateCw data-icon="inline-start" />{tr("恢复默认")}</Button>}
            <InputGroup className={cn("w-56 @max-[34rem]:w-full", !(write && query.data?.source === "custom" && !draft) && "ml-auto", !found && "@max-[34rem]:hidden")}>
              <InputGroupAddon><Search /></InputGroupAddon>
              <InputGroupInput ref={field} value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("搜索工具")} aria-label={tr("搜索工具")}
                onKeyDown={(e) => { if (e.key === "Escape" && found) { e.stopPropagation(); unfind() } }} onBlur={() => { if (!q) setFinding(false) }} />
              <InputGroupAddon align="inline-end" className="@[34rem]:hidden"><InputGroupButton size="icon-xs" aria-label={tr("关闭搜索")} onClick={unfind}><X /></InputGroupButton></InputGroupAddon>
            </InputGroup>
          </div>
          </div>
          {shown.length === 0 ? <InlineEmpty>{needle ? tr("没有与「{0}」匹配的工具", [q.trim()]) : filter === "on" ? tr("还没有启用任何工具") : tr("暂无工具")}</InlineEmpty> : (
            <Panel>
              {shown.slice(0, TOOLS_SHOWN).map((t) => (
                <PanelRow key={t.slug} asChild className="cursor-pointer gap-4 py-3 max-sm:flex-wrap">
                  <label>
                    <span className="w-48 shrink-0 truncate max-sm:w-[calc(100%-3rem)]">{toolName(p, t.slug)}</span>
                    <span className="min-w-0 flex-1 truncate text-muted-foreground max-sm:order-3 max-sm:basis-full">{t.slug}{t.description && ` · ${t.description}`}</span>
                    <Switch className="max-sm:ml-auto max-sm:order-2" checked={on.has(t.slug)} disabled={!write || save.isPending} onCheckedChange={() => toggle(t.slug)} aria-label={t.slug} />
                  </label>
                </PanelRow>
              ))}
            </Panel>
          )}
          {shown.length > TOOLS_SHOWN && <span className="text-xs text-muted-foreground">{tr("还有 {0} 个，搜索以缩小范围", [shown.length - TOOLS_SHOWN])}</span>}
          {draft && <div className="sticky bottom-4 z-10 flex items-center gap-2 rounded-xl border bg-popover py-2 pr-2 pl-4">
            <span className="min-w-0 text-sm">{draft.size === 0 ? tr("至少保留一个工具") : tr("{0} 项更改未保存", [changed])}</span>
            <Button size="sm" variant="secondary" className="ml-auto" disabled={save.isPending} onClick={() => setDraft(null)}>{tr("取消")}</Button>
            <Button size="sm" disabled={draft.size === 0 || save.isPending} onClick={() => save.mutate(Object.fromEntries(all.filter((t) => draft.has(t.slug) !== saved.has(t.slug)).map((t) => [t.slug, draft.has(t.slug)])))}>{save.isPending ? tr("保存中…") : tr("保存")}</Button>
          </div>}
        </>}
    </div>
  )
}
