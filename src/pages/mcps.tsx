import { byName, InlineEmpty, ItemCard, ItemGrid, ItemRow, ListIcons, ListSearch, ListSection, ListSort, ListToolbar, LogoBrand, LogoImg, LogoTile, NoMatch, RowMenu, useListTools } from "@/components/page-table"
import { McpListEmpty } from "@/components/mcp-list-empty"
import { useState } from "react"
import { ArrowUpRight, ChevronDown, ChevronRight, Eye, Info, Plug, Plus, PlugZap, RefreshCw, Server, Trash2 } from "lucide-react"
import { toast } from "sonner"

import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Input } from "@/components/ui/input"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { StatusBadge } from "@/components/status"
import { DetailGrid, DetailHead, DetailTabs, Facts, FactTag, HeadMore, InfoPanel, openDetail, Panel, PanelRow, Prop, Section } from "@/components/detail"
import { MenuSelect } from "@/components/menu-select"
import { cn, TEXT_LINK } from "@/lib/utils"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu"
import { Switch } from "@/components/ui/switch"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { mcpCatalog, mcpInstalled } from "@/data"
import { tr } from "@/i18n"
import { CustomizeNav, demoCustomizeCounts, scrollToAvailable } from "@/components/customize"
import { BRAND_ICONS } from "@/components/brand-icon"
import { navigate, pathOf } from "@/lib/router"
import { useNavigationGuard } from "@/components/draft-guard"
import { mcpNameFromUrl } from "@/lib/mcps"
import { LiveMcpsPage } from "@/pages/mcps-live"
import { useSession } from "@/session"
import slackLogo from "@/assets/providers/slack.png"

export function McpsPage({ sub }: { sub?: string }) {
  const { live } = useSession()
  if (live) return <LiveMcpsPage sub={sub} />
  return <DemoMcpsPage sub={sub} />
}

function DemoMcpLogo({ id, name }: { id: string; name: string }) {
  return <LogoTile>{id === "slack" ? <LogoImg src={slackLogo} fallback={name.slice(0, 1)} /> : BRAND_ICONS[id] ? <LogoBrand icon={BRAND_ICONS[id]} /> : <Server />}</LogoTile>
}

function DemoMcpsPage({ sub }: { sub?: string }) {
  const [installed, setInstalled] = useState(() => [...mcpInstalled])
  const [custom, setCustom] = useState(false)
  const [removing, setRemoving] = useState<(typeof mcpInstalled)[number] | null>(null)
  const install = (m: (typeof mcpCatalog)[number]) => { setInstalled((a) => [...a, { ...m, source: tr("托管"), enabled: 0, connected: false }]); toast(tr("已安装 {0}", [m.name]), { description: tr("连接账号并审核工具后才会开放。") }) }
  const catalog = mcpCatalog.filter((m) => !installed.some((i) => i.id === m.id))
  type Row = (typeof mcpInstalled)[number] & { installed: boolean }
  const rows: Row[] = [...installed.map((m) => ({ ...m, installed: true })), ...catalog.map((m) => ({ ...m, source: tr("托管"), enabled: 0, connected: false, installed: false }))]
  const tools = useListTools<Row>(rows, (m) => `${m.name} ${m.desc}`, byName((m: Row) => m.name))
  const connected = tools.rows.filter((m) => m.installed)
  const available = tools.rows.filter((m) => !m.installed)
  const [expanded, setExpanded] = useState({ connected: false, available: false })
  const navCounts = demoCustomizeCounts("mcps", installed.length + catalog.length)
  const mine = sub ? installed.find((m) => m.id === sub) : undefined
  const listed = sub && !mine ? mcpCatalog.find((m) => m.id === sub) : undefined
  if (mine || listed) return (
    <>
      <McpDetail key={sub} m={mine ?? { ...listed!, source: tr("托管"), enabled: 0, connected: false }} installed={!!mine}
        onInstall={() => install(listed!)} onRemove={() => setRemoving(mine!)} />
      <AlertDialog open={!!removing} onOpenChange={(o) => !o && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tr("卸载 {0}？", [removing?.name])}</AlertDialogTitle>
            <AlertDialogDescription>{tr("它的 {0} 个工具会立刻对 Agent 关闭，已授权的账号连接也会撤销。", [removing?.tools])}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tr("取消")}</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => { setInstalled((a) => a.filter((x) => x.id !== removing!.id)); toast(tr("已卸载 {0}", [removing!.name])); setRemoving(null); navigate("mcps") }}>{tr("卸载")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )

  return (
    <div className="flex flex-col gap-4">
      <ListToolbar primary={<CustomizeNav current="mcps" counts={navCounts} />}>
        <ListIcons>
          <ListSearch value={tools.q} onChange={tools.setQ} label={tr("搜索 MCP")} />
          <ListSort value={tools.sort} onValueChange={tools.setSort} options={byName((m: Row) => m.name)} />
        </ListIcons>
        {/* 添加 MCP on the segments' line, at its right end (not in the top bar). */}
        <Button onClick={() => setCustom(true)}><Plus data-icon="inline-start" />{tr("添加 MCP")}</Button>
      </ListToolbar>
      {!connected.length && !available.length && !tools.searching ? (
        <McpListEmpty discover={false} onAdd={() => setCustom(true)} />
      ) : !connected.length && !available.length ? <NoMatch onClear={() => tools.setQ("")} /> : (
        <div className="flex flex-col gap-6">
          {connected.length > 0 && <ListSection title={tr("已接入")} count={connected.length} action={connected.length > 8 && !tools.searching
            ? <Button variant="ghost" size="sm" onClick={() => setExpanded((v) => ({ ...v, connected: !v.connected }))}>{expanded.connected ? tr("收起") : tr("显示全部 {0} 个", [connected.length])}</Button> : undefined}>
            {connected.slice(0, tools.searching || expanded.connected ? connected.length : 8).map((m) => (
              <ItemRow key={m.id} media={<DemoMcpLogo id={m.id} name={m.name} />} title={m.name}
                meta={!m.connected ? tr("还没连接账号") : m.source === tr("自定义")
                  ? `${m.source} · ${(() => { try { return new URL(m.desc).host } catch { return m.desc } })()} · ${m.enabled}/${m.tools} ${tr("个工具已开启")}`
                  : `${m.source} · ${m.enabled}/${m.tools} ${tr("个工具已开启")}`}
                metaTone={!m.connected ? "danger" : undefined}
                status={m.connected ? <StatusBadge tone="ok">{tr("已连接")}</StatusBadge> : <StatusBadge tone="warn">{tr("未连接")}</StatusBadge>}
                onOpen={() => openDetail("mcps", m.id)} menu={<RowMenu items={[
                  { label: tr("查看详情"), icon: Eye, onSelect: () => openDetail("mcps", m.id) },
                  { label: m.connected ? tr("重新连接") : tr("连接"), icon: m.connected ? RefreshCw : Plug },
                  "separator",
                  { label: tr("卸载"), icon: Trash2, destructive: true, onSelect: () => setRemoving(m) },
                ]} />} />
            ))}
          </ListSection>}
          {available.length > 0 && <ListSection id="available" title={tr("可接入")} count={available.length} action={available.length > 8 && !tools.searching
            ? <Button variant="ghost" size="sm" onClick={() => setExpanded((v) => ({ ...v, available: !v.available }))}>{expanded.available ? tr("收起") : tr("显示全部 {0} 个", [available.length])}</Button> : undefined}>
            <ItemGrid>{available.slice(0, tools.searching || expanded.available ? available.length : 8).map((m) => (
              <ItemCard key={m.id} media={<DemoMcpLogo id={m.id} name={m.name} />} title={m.name} desc={m.desc}
                meta={`${tr("托管")} · ${m.tools} ${tr("个工具")}`} onOpen={() => openDetail("mcps", m.id)}
                action={{ label: tr("安装 {0}", [m.name]), onClick: () => install(mcpCatalog.find((entry) => entry.id === m.id)!) }} />
            ))}</ItemGrid>
          </ListSection>}
        </div>
      )}

      <AlertDialog open={!!removing} onOpenChange={(o) => !o && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tr("卸载 {0}？", [removing?.name])}</AlertDialogTitle>
            <AlertDialogDescription>{tr("它的 {0} 个工具会立刻对 Agent 关闭，已授权的账号连接也会撤销。", [removing?.tools])}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tr("取消")}</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => { setInstalled((a) => a.filter((x) => x.id !== removing!.id)); toast(tr("已卸载 {0}", [removing!.name])); setRemoving(null) }}>{tr("卸载")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <CustomMcpDialog open={custom} onOpenChange={setCustom} taken={[...installed, ...mcpCatalog].map((m) => m.id)} onAdd={(m) => {
        mcpInstalled.push(m)
        setInstalled((a) => [...a, m])
        setCustom(false)
        navigate(`mcps/${m.id}`)
        toast(tr("已注册并安装 {0}", [m.name]), { description: tr("连接账号并审核工具后才会开放。") })
      }} />
    </div>
  )
}

// 添加自定义 MCP, as Claude's custom-connector dialog: a title and one line, then the fields
// our console registers a server with, each with a short line under it (the identifier, which
// prefixes every tool; a description to tell installs apart; the HTTPS address; how it signs
// in), a note on trusting the server, and 取消 / 注册并安装 (off until the fields are right).
const IDENT = /^[a-z0-9-]{1,24}$/
function CustomMcpDialog({ open, onOpenChange, taken, onAdd }: { open: boolean; onOpenChange: (v: boolean) => void; taken: string[]; onAdd: (m: Mcp) => void }) {
  const [id, setId] = useState("")
  const [manualName, setManualName] = useState(false)
  const [desc, setDesc] = useState("")
  const [url, setUrl] = useState("")
  const [auth, setAuth] = useState("auto")
  const i = (manualName ? id : mcpNameFromUrl(url)).trim(), u = url.trim()
  const idBad = !!i && (!IDENT.test(i) || taken.includes(i))
  const urlBad = !!u && !/^https:\/\/[^\s/]+\.[^\s]+$/.test(u)
  const ready = !!i && !idBad && !!u && !urlBad
  const reason = !i ? tr("请填写名称。")
    : idBad ? taken.includes(i) ? tr("已经有叫 {0} 的了，换一个，比如 {0}-acme。", [i]) : tr("只能用小写字母、数字和 -。")
    : !u ? tr("请输入服务器地址。")
    : urlBad ? tr("要以 https:// 开头的完整地址。") : undefined
  const guard = useNavigationGuard()
  const reset = (v: boolean) => { if (!v) { guard.clearDirty(); setId(""); setManualName(false); setDesc(""); setUrl(""); setAuth("auto") } onOpenChange(v) }
  const close = (toAvailable = false) => {
    guard.setDirty(!!(i || u || desc.trim() || auth !== "auto"))
    guard.request(() => { reset(false); if (toAvailable) scrollToAvailable() })
  }
  const register = () => {
    if (!ready) { toast.warning(reason ?? tr("请输入服务器地址。")); return }
    onAdd({ id: i, name: i, source: tr("自定义"), tools: 0, enabled: 0, connected: false, desc: desc.trim() || u })
    reset(false)
  }
  return (
    <Dialog open={open} onOpenChange={(v) => v ? reset(true) : close()}>
      <DialogContent className="gap-5 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{tr("添加自定义 MCP")}</DialogTitle>
          <DialogDescription>
            {tr("按地址接入一个远程 MCP 服务器。常用的服务可以直接在")}
            <span className="whitespace-nowrap">{tr("「")}<button type="button" className="inline bg-transparent p-0 font-normal text-info underline decoration-info/35 underline-offset-4 hover:bg-transparent hover:decoration-info" onClick={() => close(true)}>{tr("可接入")}</button>{tr("」")}</span>
            {tr("里安装。")}
          </DialogDescription>
        </DialogHeader>
        <FieldGroup className="gap-5 [&_[data-slot=field-description]]:text-xs">
          <Field data-invalid={urlBad || undefined}>
            <FieldLabel htmlFor="m-url">{tr("服务器地址")}</FieldLabel>
            <Input id="m-url" autoFocus type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://mcp.example.com/mcp" spellCheck={false} aria-invalid={urlBad || undefined} aria-describedby={urlBad ? "m-url-error" : undefined} className="font-mono" />
            {urlBad ? <FieldError id="m-url-error" className="text-xs">{tr("要以 https:// 开头的完整地址。")}</FieldError> : <FieldDescription>{tr("HTTPS 地址，例如 https://mcp.example.com/mcp。")}</FieldDescription>}
          </Field>
          <Field data-invalid={idBad || undefined}>
            <FieldLabel htmlFor="m-id">{tr("名称")}</FieldLabel>
            <Input id="m-id" value={i} onChange={(e) => { const value = e.target.value; setId(value); setManualName(!!value) }} placeholder="linear" maxLength={24} spellCheck={false} aria-invalid={idBad || undefined} aria-describedby={idBad ? "m-id-error" : undefined} className="font-mono" />
            <div className="flex items-baseline justify-between gap-3">
              {idBad ? <FieldError id="m-id-error" className="text-xs">{taken.includes(i) ? tr("已经有叫 {0} 的了，换一个，比如 {0}-acme。", [i]) : tr("只能用小写字母、数字和 -。")}</FieldError> : <FieldDescription>{tr("按地址自动填好，可以改。显示在 MCP 列表里，也是每个工具名的前缀；小写字母、数字和 -。")}</FieldDescription>}
              <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{i.length}/24</span>
            </div>
          </Field>
          <Collapsible>
            <div className="flex items-center justify-between gap-3">
              <CollapsibleTrigger asChild><Button variant="ghost" size="sm" className="gap-2"><ChevronDown />{tr("高级选项")}</Button></CollapsibleTrigger>
              <span className="text-xs text-muted-foreground">{tr("描述、认证方式")}</span>
            </div>
            <CollapsibleContent className="pt-3">
              <FieldGroup className="gap-4 [&_[data-slot=field-description]]:text-xs">
                <Field>
                  <FieldLabel htmlFor="m-desc">{tr("描述")}<span className="font-normal text-muted-foreground">{tr("（选填）")}</span></FieldLabel>
                  <Input id="m-desc" value={desc} onChange={(e) => setDesc(e.target.value)} placeholder={tr("公司 GitHub，acme 组织下的仓库")} />
                  <FieldDescription>{tr("同一个服务装了不止一个时，Stevin 靠它区分。")}</FieldDescription>
                </Field>
                <Field>
                  <FieldLabel>{tr("认证方式")}</FieldLabel>
                  <MenuSelect value={auth} onValueChange={setAuth} label={tr("认证方式")} className="w-full" options={[
                    { value: "auto", label: tr("自动（第一次连接时由服务器决定）") }, { value: "none", label: tr("不需要") }, { value: "bearer", label: "Bearer token" }, { value: "oauth", label: "OAuth" },
                  ]} />
                  <FieldDescription>{tr("额外的请求头在连接时再填。")}</FieldDescription>
                </Field>
              </FieldGroup>
            </CollapsibleContent>
          </Collapsible>
        </FieldGroup>
        <Alert><Info /><AlertDescription>{tr("只接入你信任的开发者提供的服务器。Stevin 管不了它提供哪些工具，也不能保证这些工具一直不变。")}</AlertDescription></Alert>
        <DialogFooter>
          <Button variant="secondary" onClick={() => close()}>{tr("取消")}</Button>
          <Button onClick={register}>{tr("注册并安装")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

type Mcp = (typeof mcpInstalled)[number]
type Tool = { name: string; label: string; desc: string; access: "read" | "write" | "delete"; confirm: boolean }

// A server's tools, made up from its name and count (demo data): about half read, the rest
// write, and a delete or two, which always asks first.
const VERBS: [Tool["access"], string, string][] = [
  ["read", "search", tr("搜索")], ["read", "get", tr("读取")], ["read", "list", tr("列出")], ["write", "create", tr("创建")],
  ["write", "update", tr("更新")], ["read", "query", tr("查询")], ["write", "comment", tr("评论")], ["delete", "delete", tr("删除")],
]
const NOUNS = ["issue", "project", "page", "comment", "user", "cycle", "label", "event", "release", "document"]
function toolsOf(m: Mcp): Tool[] {
  return Array.from({ length: m.tools }, (_, i) => {
    const [access, verb, zh] = VERBS[i % VERBS.length]
    const noun = NOUNS[Math.floor(i / VERBS.length) % NOUNS.length]
    return { name: `${verb}_${noun}`, label: `${zh} ${noun}`, desc: tr("{0}{1}里的 {2}。", [zh, m.name, noun]), access, confirm: access !== "read" }
  })
}
const ACCESS = [
  { id: "read", label: tr("只读"), hint: tr("只读不写，Stevin 直接调用。"), dot: "bg-chart-2" },
  { id: "write", label: tr("写入"), hint: tr("会改动数据：默认每次先问你。"), dot: "bg-chart-3" },
  { id: "delete", label: tr("删除"), hint: tr("删除不能撤销：永远先问你，不能改成自动。"), dot: "bg-destructive" },
] as const

// A server's own page (#mcps/linear), as the live one: its tile and name, its state as a grey
// pill and ⋯ (测试连接, 移除) in the head. 概况 is what it is, the account it is connected as and
// the tools by what a call costs; 工具 is each tool, allowed or not, a group at a time.
function McpDetail({ m, installed, onInstall, onRemove }: { m: Mcp; installed: boolean; onInstall: () => void; onRemove: () => void }) {
  const [tab, setTab] = useState<"overview" | "tools">("overview")
  const [filter, setFilter] = useState("all")
  const tools = toolsOf(m)
  const [allowed, setAllowed] = useState(() => new Set(tools.slice(0, m.enabled).map((t) => t.name)))
  const flip = (name: string, v: boolean) => setAllowed((a) => { const n = new Set(a); if (v) n.add(name); else n.delete(name); return n })
  const shown = tools.filter((t) => (filter === "all" || (filter === "on") === allowed.has(t.name)))
  return (
    <div className="flex flex-col gap-8">
      <DetailHead
        media={BRAND_ICONS[m.id] ? <LogoBrand icon={BRAND_ICONS[m.id]} size="lg" /> : <Server className="size-5" />}
        title={m.name}
        meta={<span>{tr("{0} 个工具", [m.tools])}</span>}
        status={!installed ? { tone: "idle", label: tr("未安装") } : m.connected ? { tone: "ok", label: tr("已连接") } : { tone: "warn", label: tr("未连接") }}
        actions={installed ? <>
          {!m.connected && <Button variant="outline" onClick={() => toast(tr("正在连接 {0}", [m.name]))}><Plug data-icon="inline-start" />{tr("连接")}</Button>}
          <HeadMore>
            {m.connected && <DropdownMenuItem onSelect={() => toast(tr("正在重新连接 {0}", [m.name]))}><RefreshCw />{tr("重新连接")}</DropdownMenuItem>}
            <DropdownMenuItem onSelect={() => toast(tr("{0} 连接正常", [m.name]))}><PlugZap />{tr("测试连接")}</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={onRemove}><Trash2 />{tr("移除")}</DropdownMenuItem>
          </HeadMore>
        </> : <Button onClick={onInstall}><Plus data-icon="inline-start" />{tr("安装")}</Button>}
      />
      {installed && <DetailTabs className="-mt-3 -mb-2" value={tab} onValueChange={setTab} label="MCP" tabs={[{ id: "overview", label: tr("概况") }, { id: "tools", label: tr("工具"), count: tools.length }]} />}
      {installed && tab === "tools" ? (
        // The filter, then a part per kind (只读, 写入, 删除): its name and how many are allowed
        // outside the block, the whole group at once at the right (全部允许 / 全部拒绝, 自定义
        // when mixed; never on 删除); in the block each tool a row: name and what it does,
        // 需确认 when it asks, its switch; the tool's own id on hover.
        <div className="flex flex-col gap-6">
          {!tools.length ? <InlineEmpty>{tr("连接账号后，审核并启用需要的工具。")}</InlineEmpty> : <>
          <Tabs value={filter} onValueChange={setFilter}>
            <TabsList>
              <TabsTrigger value="all" aria-controls={undefined} className="gap-1.5 px-3">{tr("全部")}<span className="text-muted-foreground tabular-nums">{tools.length}</span></TabsTrigger>
              <TabsTrigger value="on" aria-controls={undefined} className="gap-1.5 px-3">{tr("已允许")}<span className="text-muted-foreground tabular-nums">{allowed.size}</span></TabsTrigger>
              <TabsTrigger value="off" aria-controls={undefined} className="gap-1.5 px-3">{tr("未允许")}<span className="text-muted-foreground tabular-nums">{tools.length - allowed.size}</span></TabsTrigger>
            </TabsList>
          </Tabs>
          {ACCESS.map((g) => {
            const rows = shown.filter((t) => t.access === g.id)
            const all = tools.filter((t) => t.access === g.id)
            if (!rows.length) return null
            const n = all.filter((t) => allowed.has(t.name)).length
            const mode = n === all.length ? "allow" : n === 0 ? "deny" : "custom"
            const setMode = (v: string) => setAllowed((a) => v === "allow" ? new Set([...a, ...all.map((t) => t.name)]) : new Set([...a].filter((x) => !all.some((t) => t.name === x))))
            return (
              <Section key={g.id} title={tr("{0}工具", [g.label])} hint={<>{n}/{all.length} · {g.hint}</>}
                action={g.id !== "delete" ? <MenuSelect size="sm" align="end" value={mode} onValueChange={setMode} label={tr("{0}工具", [g.label])} className="w-28"
                  options={[{ value: "allow", label: tr("全部允许") }, { value: "deny", label: tr("全部拒绝") }, { value: "custom", label: tr("自定义"), disabled: true }]} /> : undefined}>
                <Panel role="list">
                  {rows.map((t) => (
                    <PanelRow key={t.name} role="listitem" className="gap-4 py-3">
                      <div className="min-w-0 flex-1" title={t.name}>
                        <div className="truncate">{t.label}</div>
                        <div className="truncate text-xs text-muted-foreground">{t.desc}</div>
                      </div>
                      {t.confirm && <FactTag className="bg-background">{tr("需确认")}</FactTag>}
                      <Tooltip>
                        {/* The trigger is a wrapper: on the switch itself the tooltip's data-state would replace checked / unchecked. */}
                        <TooltipTrigger asChild>
                          <span className="inline-flex"><Switch checked={allowed.has(t.name)} onCheckedChange={(v) => flip(t.name, v)} aria-label={tr("允许 Stevin 使用 {0}", [t.label])} /></span>
                        </TooltipTrigger>
                        <TooltipContent>{tr("允许 Stevin 使用")}</TooltipContent>
                      </Tooltip>
                    </PanelRow>
                  ))}
                </Panel>
              </Section>
            )
          })}
          </>}
        </div>
      ) : (
      <DetailGrid className="gap-x-12 gap-y-8" aside={
        <Facts>
          {installed && <Prop label={tr("账号")}>{m.connected ? <span>lin@stevin.ai</span> : <span className="text-muted-foreground">{tr("还没连接")}</span>}</Prop>}
          <Prop label={tr("来源")}><FactTag className="w-fit">{installed ? m.source : tr("托管")}</FactTag></Prop>
          <Prop label={tr("主页")}><a href={pathOf("mcps")} className={cn("w-fit", TEXT_LINK)}>{m.name}<ArrowUpRight className="ml-0.5 inline size-3.5" /></a></Prop>
        </Facts>
      }>
        <p className="max-w-3xl text-sm leading-6 [overflow-wrap:anywhere]">{m.desc}</p>
        {!installed ? (
          <Section title={tr("安装后")}>
            <p className="text-sm leading-6 text-muted-foreground">{tr("安装只是记录选择：连接账号、逐个审核工具之前，Stevin 用不到它的任何工具。")}</p>
            <Button className="w-fit" onClick={onInstall}><Plus data-icon="inline-start" />{tr("安装")} {m.name}</Button>
          </Section>
        ) : <>
          {!m.connected && <InfoPanel section={tr("连接状态")} tone="warn" title={tr("还没连接")} body={tr("连接账号后，审核并启用需要的工具。")}
            actions={<Button size="sm" variant="outline" onClick={() => toast(tr("正在连接 {0}", [m.name]))}><Plug data-icon="inline-start" />{tr("连接")}</Button>} />}
          {tools.length > 0 && <Section title={tr("工具")} hint={tr("已允许 {0} / {1}", [allowed.size, tools.length])}>
            <Panel role="list">
              {ACCESS.map((g) => {
                const all = tools.filter((t) => t.access === g.id)
                if (!all.length) return null
                return <PanelRow key={g.id} role="listitem" className="p-0">
                  <button type="button" className="grid min-h-14 w-full min-w-0 grid-cols-[7rem_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 py-3 text-left outline-none focus-visible:underline max-sm:grid-cols-[minmax(0,1fr)_auto]" onClick={() => setTab("tools")}>
                    <span className="text-muted-foreground max-sm:col-start-1 max-sm:row-start-1">{tr("{0}工具", [g.label])}</span>
                    <span className="line-clamp-2 min-w-0 max-sm:col-span-2 max-sm:col-start-1 max-sm:row-start-2">{all.map((t) => t.label).join(", ")}</span>
                    <span className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground tabular-nums max-sm:col-start-2 max-sm:row-start-1">
                      {all.filter((t) => allowed.has(t.name)).length}/{all.length}
                      <ChevronRight className="size-4" />
                    </span>
                  </button>
                </PanelRow>
              })}
            </Panel>
          </Section>}
        </>}
      </DetailGrid>
      )}
    </div>
  )
}
