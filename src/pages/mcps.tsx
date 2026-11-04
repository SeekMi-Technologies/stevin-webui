import { useDemo } from "@/demo"
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { FillerRows, ListTable, ListToolbar, LogoTile, NameCell, NoMatch, RowMenu, TablePager, usePaged } from "@/components/page-table"
import { useEffect, useState } from "react"
import { ChevronDown, ExternalLink, Plus, PlugZap, Server, Trash2 } from "lucide-react"
import { toast } from "sonner"

import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { StatusBadge } from "@/components/status"
import { DetailGrid, DetailHead, DetailIntro, FactsCard, HeadMore, HeadState, openDetail } from "@/components/detail"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu"
import { Switch } from "@/components/ui/switch"
import { mcpCatalog, mcpInstalled } from "@/data"
import { tr } from "@/i18n"

export function McpsPage({ sub }: { sub?: string }) {
  const { fresh } = useDemo()
  const [installed, setInstalled] = useState(fresh ? [] : mcpInstalled)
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
  const paged = usePaged(rows, view)
  const mine = sub ? installed.find((m) => m.id === sub) : undefined
  const listed = sub && !mine ? mcpCatalog.find((m) => m.id === sub) : undefined
  if (mine || listed) return (
    <>
      <McpDetail m={mine ?? { ...listed!, source: tr("托管"), enabled: 0, connected: false }} installed={!!mine}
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
      <ListToolbar value={view} onValueChange={setView} tabs={[
        { value: "yours", label: tr("已接入"), count: installed.length },
        { value: "discover", label: tr("可接入"), count: catalog.length },
      ]} />
      {view === "yours" && installed.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon"><Server /></EmptyMedia>
            <EmptyTitle>{tr("还没有安装 MCP")}</EmptyTitle>
            <EmptyDescription>{tr("MCP 服务给 Stevin 更多工具，比如 Linear、Notion、Sentry。装好、连上账号、逐个审核工具后才会开放。")}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent><Button size="sm" onClick={() => setView("discover")}>{tr("查看可接入的 MCP")}</Button></EmptyContent>
        </Empty>
      ) : rows.length ? (
        <ListTable>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>{tr("名称")}</TableHead>
              <TableHead className="hidden w-24 md:table-cell">{tr("工具")}</TableHead>
              <TableHead className="w-32">{tr("状态")}</TableHead>
              <TableHead className="w-12" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {paged.rows.map((m) => {
              const mine = installed.find((i) => i.id === m.id)
              return (
                <TableRow key={m.id} className="cursor-pointer" onClick={() => openDetail("mcps", m.id)}>
                  <TableCell className="max-w-0"><NameCell media={<LogoTile>{m.name.slice(0, 1)}</LogoTile>} title={m.name} sub={mine ? `${mine.source} · ${m.desc}` : m.desc} /></TableCell>
                  <TableCell className="hidden md:table-cell tabular-nums">{mine ? tr("{0}/{1} 个", [mine.enabled, m.tools]) : tr("{0} 个", [m.tools])}</TableCell>
                  <TableCell onClick={(e) => mine || e.stopPropagation()}>
                    {mine ? (mine.connected ? <StatusBadge tone="ok">{tr("已连接")}</StatusBadge> : <StatusBadge tone="warn">{tr("未连接")}</StatusBadge>)
                      : <Button size="sm" variant="outline" onClick={() => install(m as (typeof mcpCatalog)[number])}>{tr("安装")}</Button>}
                  </TableCell>
                  <TableCell>
                    <RowMenu items={mine ? [
                      { label: tr("查看详情"), onSelect: () => openDetail("mcps", m.id) },
                      { label: mine.connected ? tr("重新连接") : tr("连接") },
                      "separator",
                      { label: tr("卸载"), destructive: true, onSelect: () => setRemoving(mine) },
                    ] : [
                      { label: tr("查看详情"), onSelect: () => openDetail("mcps", m.id) },
                      { label: tr("安装"), onSelect: () => install(m as (typeof mcpCatalog)[number]) },
                    ]} />
                  </TableCell>
                </TableRow>
              )
            })}
            <FillerRows paged={paged} cols={4} />
          </TableBody>
        </ListTable>
      ) : <NoMatch />}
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

      <Dialog open={custom} onOpenChange={setCustom}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Server className="size-4" />{tr("添加自定义 MCP")}</DialogTitle>
            <DialogDescription>{tr("按地址注册一个服务器。安装只是记录选择，在连接并审核工具之前不会开放任何工具。")}</DialogDescription>
          </DialogHeader>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="m-name">{tr("名称")}</FieldLabel>
              <Input id="m-name" placeholder={tr("内部 CRM")} />
            </Field>
            <Field>
              <FieldLabel htmlFor="m-url">{tr("服务器地址")}</FieldLabel>
              <Input id="m-url" type="url" placeholder="https://mcp.example.com/sse" className="font-mono" />
              <FieldDescription>{tr("支持 SSE 和 Streamable HTTP。")}</FieldDescription>
            </Field>
          </FieldGroup>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCustom(false)}>{tr("取消")}</Button>
            <Button onClick={() => { setCustom(false); toast(tr("已注册，等待安装")) }}>{tr("注册")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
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
  return (
    <div className="flex flex-col gap-8">
      <DetailHead
        media={m.name.slice(0, 1)}
        title={m.name}
        // The same head as every second-level page: its state a dot in the meta line, ⋯ and the
        // switch at the far right; not installed yet, one 安装 button there.
        meta={<>
          {!installed ? <HeadState tone="idle">{tr("未安装")}</HeadState> : !on ? <HeadState tone="idle">{tr("已停用")}</HeadState> : m.connected ? <HeadState tone="ok">{tr("已连接")}</HeadState> : <HeadState tone="warn">{tr("未连接")}</HeadState>}
          <span>{m.source}</span><span>{tr("{0} 个工具", [m.tools])}</span>
          <a href="#mcps" className="hover:text-foreground">{tr("主页")}<ExternalLink className="ml-0.5 inline size-3" /></a>
        </>}
        toggle={installed ? { checked: on, onCheckedChange: setOn, label: on ? tr("停用 {0}", [m.name]) : tr("启用 {0}", [m.name]) } : undefined}
        actions={installed ? (
          <HeadMore>
            <DropdownMenuItem onSelect={() => toast(tr("{0} 连接正常", [m.name]))}><PlugZap />{tr("测试连接")}</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={onRemove}><Trash2 />{tr("卸载")}</DropdownMenuItem>
          </HeadMore>
        ) : <Button onClick={onInstall}><Plus data-icon="inline-start" />{tr("安装")}</Button>}
      />
      <DetailIntro>{m.desc}</DetailIntro>
      {!installed ? (
        <DetailGrid aside={<FactsCard title={tr("概况")} rows={[[tr("来源"), tr("托管")], [tr("工具"), tr("{0} 个", [m.tools])]]} />}>
          <Card>
            <CardHeader><CardTitle>{tr("安装后")}</CardTitle><CardDescription>{tr("安装只是记录选择：连接账号、逐个审核工具之前，Stevin 用不到它的任何工具。")}</CardDescription></CardHeader>
            <CardContent><Button onClick={onInstall}><Plus data-icon="inline-start" />{tr("安装")} {m.name}</Button></CardContent>
          </Card>
        </DetailGrid>
      ) : (
        <DetailGrid aside={
          <FactsCard title={tr("连接|卡片")} action={<Button variant="outline" size="sm">{m.connected ? tr("重新连接") : tr("连接")}</Button>} rows={[
            [tr("状态"), m.connected ? tr("已连接") : tr("未连接")],
            [tr("账号"), m.connected ? "lin@stevin.ai" : "—"],
            [tr("上次检查"), tr("今天 14:02")],
            [tr("已审核"), tr("{0}/{1} 个工具", [allowed.size, m.tools])],
          ]} />
        }>
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Tabs value={filter} onValueChange={setFilter}>
                <TabsList>
                  <TabsTrigger value="all" className="gap-1.5 px-3">{tr("全部")}<span className="text-muted-foreground tabular-nums">{tools.length}</span></TabsTrigger>
                  <TabsTrigger value="on" className="gap-1.5 px-3">{tr("已允许")}<span className="text-muted-foreground tabular-nums">{allowed.size}</span></TabsTrigger>
                  <TabsTrigger value="off" className="gap-1.5 px-3">{tr("未允许")}<span className="text-muted-foreground tabular-nums">{tools.length - allowed.size}</span></TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
            {ACCESS.map((g) => {
              const rows = shown.filter((t) => t.access === g.id)
              if (!rows.length) return null
              const all = tools.filter((t) => t.access === g.id)
              return (
                <Collapsible key={g.id} defaultOpen asChild>
                  <Card className="gap-0 py-0">
                    <CardHeader className="py-3">
                      <CollapsibleTrigger className="group/tg flex items-center gap-2 text-left text-sm font-medium">
                        <ChevronDown className="size-4 text-muted-foreground transition-transform group-data-[state=closed]/tg:-rotate-90" />
                        <span className={`size-2 rounded-full ${g.dot}`} aria-hidden="true" />{g.label}
                        <span className="font-normal text-muted-foreground tabular-nums">{all.filter((t) => allowed.has(t.name)).length} / {all.length}</span>
                      </CollapsibleTrigger>
                    </CardHeader>
                    <CollapsibleContent>
                      <CardContent className="border-t pb-1">
                        {/* The group's bulk switches sit with its list, at the end of the hint line
                            (never on 删除: each of those is asked every time). */}
                        <div className="flex items-center gap-2 py-3">
                          <p className="flex-1 text-xs text-muted-foreground">{g.hint}</p>
                          {g.id !== "delete" && <>
                            <Button variant="ghost" size="xs" onClick={() => setAllowed((a) => new Set([...a, ...all.map((t) => t.name)]))}>{tr("全部允许")}</Button>
                            <Button variant="ghost" size="xs" onClick={() => setAllowed((a) => new Set([...a].filter((n) => !all.some((t) => t.name === n))))}>{tr("全部拒绝")}</Button>
                          </>}
                        </div>
                        {rows.map((t) => (
                          <div key={t.name} className="flex items-center gap-4 border-t py-3">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2"><span className="font-medium">{t.label}</span><Badge variant="outline" className="hidden font-mono font-normal sm:inline-flex">{t.name}</Badge></div>
                              <div className="truncate text-xs text-text-secondary">{t.desc}</div>
                            </div>
                            {t.confirm ? <Badge variant="secondary">{tr("需确认")}</Badge> : <span className="text-xs text-muted-foreground">{tr("自动")}</span>}
                            <Switch checked={allowed.has(t.name)} onCheckedChange={(v) => flip(t.name, v)} aria-label={tr("允许 {0}", [t.label])} />
                          </div>
                        ))}
                      </CardContent>
                    </CollapsibleContent>
                  </Card>
                </Collapsible>
              )
            })}
          </div>
        </DetailGrid>
      )}
    </div>
  )
}
