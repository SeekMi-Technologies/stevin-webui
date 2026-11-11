import { useDemo } from "@/demo"
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { byName, OpenableTableRow, InlineEmpty, FillerRows, ListIcons, ListSearch, ListSort, ListTable, ListToolbar, LogoTile, NameCell, NoMatch, PageEmpty, RowMenu, TablePager, useListTools, usePaged } from "@/components/page-table"
import { useEffect, useState } from "react"
import { ChevronDown, Eye, ExternalLink, Plug, Plus, PlugZap, RefreshCw, Server, Trash2 } from "lucide-react"
import { toast } from "sonner"

import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { StatusBadge } from "@/components/status"
import { DetailGrid, DetailHead, HeadMore, openDetail, Prop, SidePanel } from "@/components/detail"
import { MenuSelect } from "@/components/menu-select"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { cn } from "@/lib/utils"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu"
import { Switch } from "@/components/ui/switch"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { mcpCatalog, mcpInstalled } from "@/data"
import { tr } from "@/i18n"
import { CustomizeNav } from "@/components/customize"
import { BRAND_ICONS, BrandIcon } from "@/components/brand-icon"

export function McpsPage({ sub }: { sub?: string }) {
  const { fresh } = useDemo()
  const [installed, setInstalled] = useState(() => (fresh ? [] : [...mcpInstalled]))
  const [view, setView] = useState("yours")
  const [custom, setCustom] = useState(false)
  const [removing, setRemoving] = useState<(typeof mcpInstalled)[number] | null>(null)
  useEffect(() => {
    const on = () => setCustom(true)
    window.addEventListener("hl:new-mcp", on)
    return () => window.removeEventListener("hl:new-mcp", on)
  }, [])
  const install = (m: (typeof mcpCatalog)[number]) => { setInstalled((a) => [...a, { ...m, source: tr("托管"), enabled: 0, connected: false }]); toast(tr("已安装 {0}", [m.name]), { description: tr("连接账号并审核工具后才会开放。") }) }
  const catalog = mcpCatalog.filter((m) => !installed.some((i) => i.id === m.id))
  const rows = view === "yours" ? installed : catalog
  type Row = (typeof rows)[number]
  const tools = useListTools<Row>(rows, (m) => `${m.name} ${m.desc}`, byName((m: Row) => m.name))
  const paged = usePaged(tools.rows, `${view}|${tools.key}`)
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
            <AlertDialogAction variant="destructive" onClick={() => { setInstalled((a) => a.filter((x) => x.id !== removing!.id)); toast(tr("已卸载 {0}", [removing!.name])); setRemoving(null); location.hash = "mcps" }}>{tr("卸载")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )

  return (
    <div className="flex flex-col gap-4">
      <ListToolbar lead={<CustomizeNav current="mcps" />} value={view} onValueChange={setView} tabs={[
        { value: "yours", label: tr("已接入"), count: installed.length },
        { value: "discover", label: tr("可接入"), count: catalog.length },
      ]}>
        {!(view === "yours" && installed.length === 0) && <ListIcons>
          <ListSearch value={tools.q} onChange={tools.setQ} label={tr("搜索 MCP")} />
          <ListSort value={tools.sort} onValueChange={tools.setSort} options={byName((m: Row) => m.name)} />
        </ListIcons>}
        {/* 添加 MCP on the segments' line, at its right end (not in the top bar). */}
        <Button onClick={() => setCustom(true)}><Plus data-icon="inline-start" />{tr("添加 MCP")}</Button>
      </ListToolbar>
      {view === "yours" && installed.length === 0 ? (
        <PageEmpty icon={<Server />} title={tr("添加 MCP 工具")} description={tr("连接更多服务，审核后启用需要的工具。")}>
          <Button variant="secondary" onClick={() => setView("discover")}>{tr("查看可接入的 MCP")}</Button>
        </PageEmpty>
      ) : tools.rows.length ? (
        <ListTable>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>{tr("名称")}</TableHead>
              <TableHead className="hidden w-32 md:table-cell">{view === "yours" ? tr("已启用 / 总工具") : tr("工具数量")}</TableHead>
              <TableHead className="w-32">{tr("状态")}</TableHead>
              <TableHead className="w-12"><span className="sr-only">{tr("操作")}</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {paged.rows.map((m) => {
              const mine = installed.find((i) => i.id === m.id)
              return (
                <OpenableTableRow key={m.id} onOpen={() => openDetail("mcps", m.id)}>
                  <TableCell className="max-w-0"><NameCell media={<LogoTile>{BRAND_ICONS[m.id] ? <BrandIcon icon={BRAND_ICONS[m.id]} /> : <Server />}</LogoTile>} title={m.name} sub={mine ? `${mine.source} · ${m.desc}` : m.desc} /></TableCell>
                  <TableCell className="hidden md:table-cell tabular-nums">{mine ? tr("{0}/{1} 个", [mine.enabled, m.tools]) : tr("{0} 个", [m.tools])}</TableCell>
                  <TableCell onClick={(e) => mine || e.stopPropagation()}>
                    {mine ? (mine.connected ? <StatusBadge tone="ok">{tr("已连接")}</StatusBadge> : <StatusBadge tone="warn">{tr("未连接")}</StatusBadge>)
                      : <Button size="sm" variant="outline" onClick={() => install(m as (typeof mcpCatalog)[number])}>{tr("安装")}</Button>}
                  </TableCell>
                  <TableCell>
                    <RowMenu items={mine ? [
                      { label: tr("查看详情"), icon: Eye, onSelect: () => openDetail("mcps", m.id) },
                      { label: mine.connected ? tr("重新连接") : tr("连接"), icon: mine.connected ? RefreshCw : Plug },
                      "separator",
                      { label: tr("卸载"), icon: Trash2, destructive: true, onSelect: () => setRemoving(mine) },
                    ] : [
                      { label: tr("查看详情"), icon: Eye, onSelect: () => openDetail("mcps", m.id) },
                      { label: tr("安装"), icon: Plus, onSelect: () => install(m as (typeof mcpCatalog)[number]) },
                    ]} />
                  </TableCell>
                </OpenableTableRow>
              )
            })}
            <FillerRows paged={paged} cols={4} />
          </TableBody>
        </ListTable>
      ) : <NoMatch onClear={tools.searching ? () => tools.setQ("") : undefined} />}
      <TablePager paged={paged} />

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
        location.hash = `mcps/${m.id}`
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
  const [desc, setDesc] = useState("")
  const [url, setUrl] = useState("")
  const [auth, setAuth] = useState("auto")
  const i = id.trim(), u = url.trim()
  const idBad = !!i && (!IDENT.test(i) || taken.includes(i))
  const urlBad = !!u && !/^https:\/\/[^\s/]+\.[^\s]+$/.test(u)
  const ready = !!i && !idBad && !!u && !urlBad
  const reason = !i ? tr("请填写标识。")
    : idBad ? taken.includes(i) ? tr("已经有叫 {0} 的了，换一个，比如 {0}-acme。", [i]) : tr("只能用小写字母、数字和 -。")
    : !u ? tr("请输入服务器地址。")
    : urlBad ? tr("要以 https:// 开头的完整地址。") : undefined
  const register = () => {
    if (!ready) { toast.warning(reason ?? tr("请输入服务器地址。")); return }
    onAdd({ id: i, name: i, source: tr("自定义"), tools: 0, enabled: 0, connected: false, desc: desc.trim() || u })
  }
  const reset = (v: boolean) => { if (!v) { setId(""); setDesc(""); setUrl(""); setAuth("auto") } onOpenChange(v) }
  return (
    <Dialog open={open} onOpenChange={reset}>
      <DialogContent className="gap-5 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{tr("添加自定义 MCP")}</DialogTitle>
          <DialogDescription>{tr("按地址接入一个远程 MCP 服务器：厂商的官方服务器，或者你们自己部署的。")}</DialogDescription>
        </DialogHeader>
        <FieldGroup className="gap-5">
          <Field data-invalid={idBad || undefined}>
            <FieldLabel htmlFor="m-id">{tr("标识")}</FieldLabel>
            <Input id="m-id" value={id} onChange={(e) => setId(e.target.value)} placeholder="linear" maxLength={24} spellCheck={false} aria-invalid={idBad || undefined} className="font-mono" />
            <FieldDescription className="flex justify-between gap-3">
              <span>{i && taken.includes(i) ? tr("已经有叫 {0} 的了，换一个，比如 {0}-acme。", [i]) : idBad ? tr("只能用小写字母、数字和 -。") : tr("小写字母、数字和 -；会成为每个工具名的前缀。")}</span>
              <span className="shrink-0 tabular-nums">{i.length}/24</span>
            </FieldDescription>
          </Field>
          <Field>
            <FieldLabel htmlFor="m-desc">{tr("描述")}<span className="font-normal text-muted-foreground">{tr("（选填）")}</span></FieldLabel>
            <Input id="m-desc" value={desc} onChange={(e) => setDesc(e.target.value)} placeholder={tr("公司 GitHub，acme 组织下的仓库")} />
            <FieldDescription>{tr("同一个服务装了不止一个时，Stevin 靠它区分。")}</FieldDescription>
          </Field>
          <Field data-invalid={urlBad || undefined}>
            <FieldLabel htmlFor="m-url">{tr("服务器地址")}</FieldLabel>
            <Input id="m-url" type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://mcp.example.com/mcp" spellCheck={false} aria-invalid={urlBad || undefined} className="font-mono" />
            <FieldDescription>{urlBad ? tr("要以 https:// 开头的完整地址。") : tr("只支持 HTTPS。")}</FieldDescription>
          </Field>
          <Field>
            <FieldLabel>{tr("认证方式")}</FieldLabel>
            <MenuSelect value={auth} onValueChange={setAuth} label={tr("认证方式")} className="w-full" options={[
              { value: "auto", label: tr("自动（第一次连接时由服务器决定）") }, { value: "none", label: tr("不需要") }, { value: "bearer", label: "Bearer token" }, { value: "oauth", label: "OAuth" },
            ]} />
            <FieldDescription>{tr("额外的请求头在连接时再填。")}</FieldDescription>
          </Field>
        </FieldGroup>
        <p className="text-xs text-muted-foreground">{tr("只接入你信任的开发者提供的服务器。Stevin 管不了它提供哪些工具，也不能保证这些工具一直不变。")}</p>
        <DialogFooter>
          <Button variant="outline" onClick={() => reset(false)}>{tr("取消")}</Button>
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

// A server's own page (#mcps/linear), as the console's: its tile, name and state, source and
// tool count; the switch and ⋯ (Test, Uninstall) in the head. The connection at the side; the
// tools grouped by what a call costs, each group folding, each tool allowed or not.
function McpDetail({ m, installed, onInstall, onRemove }: { m: Mcp; installed: boolean; onInstall: () => void; onRemove: () => void }) {
  const [on, setOn] = useState(true)
  const [filter, setFilter] = useState("all")
  const tools = toolsOf(m)
  const [allowed, setAllowed] = useState(() => new Set(tools.slice(0, m.enabled).map((t) => t.name)))
  const flip = (name: string, v: boolean) => setAllowed((a) => { const n = new Set(a); if (v) n.add(name); else n.delete(name); return n })
  const shown = tools.filter((t) => (filter === "all" || (filter === "on") === allowed.has(t.name)))
  const firstGroupId = ACCESS.find((g) => shown.some((t) => t.access === g.id))?.id
  return (
    <div className="flex flex-col gap-8">
      <DetailHead
        media={BRAND_ICONS[m.id] ? <BrandIcon icon={BRAND_ICONS[m.id]} className="size-5" /> : <Server />}
        title={m.name}
        // The same head as every second-level page: its state a dot in the meta line, ⋯ and the
        // switch at the far right; not installed yet, one 安装 button there.
        meta={<>
          {!installed ? <StatusBadge tone="idle">{tr("未安装")}</StatusBadge> : !on ? <StatusBadge tone="idle">{tr("已停用")}</StatusBadge> : m.connected ? <StatusBadge tone="ok">{tr("已连接")}</StatusBadge> : <StatusBadge tone="warn">{tr("未连接")}</StatusBadge>}
          <span>{tr("{0} 个工具", [m.tools])}</span>
        </>}
        toggle={installed ? { checked: on, onCheckedChange: setOn, label: on ? tr("停用 {0}", [m.name]) : tr("启用 {0}", [m.name]) } : undefined}
        actions={installed ? <>
          {!m.connected && <Button variant="outline" onClick={() => toast(tr("正在连接 {0}", [m.name]))}><Plug data-icon="inline-start" />{tr("连接")}</Button>}
          <HeadMore>
            {m.connected && <DropdownMenuItem onSelect={() => toast(tr("正在重新连接 {0}", [m.name]))}><RefreshCw />{tr("重新连接")}</DropdownMenuItem>}
            <DropdownMenuItem onSelect={() => toast(tr("{0} 连接正常", [m.name]))}><PlugZap />{tr("测试连接")}</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={onRemove}><Trash2 />{tr("卸载")}</DropdownMenuItem>
          </HeadMore>
        </> : <Button onClick={onInstall}><Plus data-icon="inline-start" />{tr("安装")}</Button>}
      />
      {/* As an automation's page: the main column holds 工具, the grey panel at the right what the
          server is (简介, the account it is connected as, where it comes from, its home page). */}
      <DetailGrid aside={
        <SidePanel>
          <Prop label={tr("简介")}><span>{m.desc}</span></Prop>
          {installed && <Prop label={tr("账号")}>{m.connected ? <span>lin@stevin.ai</span> : <span className="text-muted-foreground">{tr("还没连接")}</span>}</Prop>}
          <Prop label={tr("来源")}><span>{installed ? m.source : tr("托管")}</span></Prop>
          <Prop label={tr("主页")}><a href="#mcps" className="w-fit underline-offset-4 hover:underline">{m.name}<ExternalLink className="ml-1 inline size-3.5 text-muted-foreground" /></a></Prop>
        </SidePanel>
      }>
      {!installed ? (
          <Card>
            <CardHeader><CardTitle>{tr("安装后")}</CardTitle><CardDescription>{tr("安装只是记录选择：连接账号、逐个审核工具之前，Stevin 用不到它的任何工具。")}</CardDescription></CardHeader>
            <CardContent><Button onClick={onInstall}><Plus data-icon="inline-start" />{tr("安装")} {m.name}</Button></CardContent>
          </Card>
      ) : (
        // One block: 工具, its count and how many are allowed; the filter; then one card with a
        // folding section per kind (只读, 写入, 删除): its name and count, a line on what it
        // means and, at the right, the whole group at once (全部允许 / 全部拒绝, 自定义 when
        // mixed; never on 删除). Each tool a row: name and what it does, 需确认 when it asks,
        // its switch; the tool's own id on hover.
        // No heading over it (the integration page's 能力 has none either): the segments say how
        // many there are and how many are allowed; each group's own row carries its count.
        <div className="flex flex-col gap-3">
          {!tools.length ? <InlineEmpty>{tr("连接账号后，审核并启用需要的工具。")}</InlineEmpty> : <>
          <Tabs value={filter} onValueChange={setFilter}>
            <TabsList>
              <TabsTrigger value="all" aria-controls={undefined} className="gap-1.5 px-3">{tr("全部")}<span className="text-muted-foreground tabular-nums">{tools.length}</span></TabsTrigger>
              <TabsTrigger value="on" aria-controls={undefined} className="gap-1.5 px-3">{tr("已允许")}<span className="text-muted-foreground tabular-nums">{allowed.size}</span></TabsTrigger>
              <TabsTrigger value="off" aria-controls={undefined} className="gap-1.5 px-3">{tr("未允许")}<span className="text-muted-foreground tabular-nums">{tools.length - allowed.size}</span></TabsTrigger>
            </TabsList>
          </Tabs>
          <Card className="gap-0 py-0">
            {ACCESS.map((g, gi) => {
              const rows = shown.filter((t) => t.access === g.id)
              const requiresConfirmation = rows.some((t) => t.confirm)
              const all = tools.filter((t) => t.access === g.id)
              if (!rows.length) return null
              const n = all.filter((t) => allowed.has(t.name)).length
              const mode = n === all.length ? "allow" : n === 0 ? "deny" : "custom"
              const setMode = (v: string) => {
                if (v === "allow") setAllowed((a) => new Set([...a, ...all.map((t) => t.name)]))
                else if (v === "deny") setAllowed((a) => new Set([...a].filter((x) => !all.some((t) => t.name === x))))
              }
              return (
                <Collapsible key={g.id} defaultOpen={g.id === firstGroupId} className={cn(gi > 0 && "border-t")}>
                  {/* One line, as Claude's tool groups: ⌄, the kind, its count, the whole-group control
                      at the right, all on one centre line; what the kind means is the first line
                      of the open group, set under the name like the tools. */}
                  <div className="flex h-12 items-center gap-3 bg-muted/30 px-5">
                    <CollapsibleTrigger className="group/tg flex min-w-0 flex-1 items-center gap-2 text-left">
                      <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-data-[state=closed]/tg:-rotate-90" />
                      <span className="font-medium">{g.label}</span>
                      <Badge variant="outline" className="rounded-full font-normal tabular-nums">{n}/{all.length}</Badge>
                    </CollapsibleTrigger>
                    {g.id !== "delete" && (
                      <ToggleGroup type="single" variant="outline" size="sm" spacing={0} value={mode} onValueChange={setMode} aria-label={tr("{0}工具", [g.label])} className="shrink-0">
                        <ToggleGroupItem value="allow"><span className="max-sm:hidden">{tr("全部允许")}</span><span className="sm:hidden">{tr("允许")}</span></ToggleGroupItem>
                        <ToggleGroupItem value="deny"><span className="max-sm:hidden">{tr("全部拒绝")}</span><span className="sm:hidden">{tr("拒绝")}</span></ToggleGroupItem>
                        <ToggleGroupItem value="custom" disabled><span>{tr("自定义")}</span></ToggleGroupItem>
                      </ToggleGroup>
                    )}
                  </div>
                  <CollapsibleContent>
                    {requiresConfirmation && <p className="border-t py-2.5 pr-5 pl-11 text-xs text-muted-foreground">{tr("标有「需确认」的工具，Stevin 每次调用前都会先问你。")}</p>}
                    <p className={cn("py-2.5 pr-5 pl-11 text-xs text-muted-foreground", !requiresConfirmation && "border-t")}>{g.hint}</p>
                    {rows.map((t) => (
                      <div key={t.name} className="flex items-center gap-4 border-t py-3 pr-5 pl-11">
                        <div className="min-w-0 flex-1" title={t.name}>
                          <div className="truncate">{t.label}</div>
                          <div className="truncate text-xs text-muted-foreground">{t.desc}</div>
                        </div>
                        {t.confirm && <Badge variant="secondary" className="font-normal">{tr("需确认")}</Badge>}
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Switch checked={allowed.has(t.name)} onCheckedChange={(v) => flip(t.name, v)} aria-label={tr("允许 Stevin 使用 {0}", [t.label])} />
                          </TooltipTrigger>
                          <TooltipContent>{tr("允许 Stevin 使用")}</TooltipContent>
                        </Tooltip>
                      </div>
                    ))}
                  </CollapsibleContent>
                </Collapsible>
              )
            })}
          </Card>
          </>}
        </div>
      )}
      </DetailGrid>
    </div>
  )
}
