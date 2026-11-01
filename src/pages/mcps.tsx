import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ListTable, LogoTile, NameCell, RowMenu } from "@/components/page-table"
import { useEffect, useState } from "react"
import { ChevronDown, Ellipsis, ExternalLink, Plus, Search, Server } from "lucide-react"
import { toast } from "sonner"

import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { StatusBadge } from "@/components/status"
import { DetailGrid, DetailHead, FactsCard, openDetail } from "@/components/detail"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Switch } from "@/components/ui/switch"
import { Kbd } from "@/components/ui/kbd"
import { mcpCatalog, mcpInstalled } from "@/data"

export function McpsPage({ sub }: { sub?: string }) {
  const [installed, setInstalled] = useState(mcpInstalled)
  const [q, setQ] = useState("")
  const [custom, setCustom] = useState(false)
  const [removing, setRemoving] = useState<(typeof mcpInstalled)[number] | null>(null)
  useEffect(() => {
    const on = () => setCustom(true)
    window.addEventListener("hl:new-mcp", on)
    return () => window.removeEventListener("hl:new-mcp", on)
  }, [])
  const install = (m: (typeof mcpCatalog)[number]) => { setInstalled((a) => [...a, { ...m, source: "托管", enabled: 0, connected: false }]); toast(`已安装 ${m.name}`, { description: "连接账号并审核工具后才会开放。" }) }
  const mine = sub ? installed.find((m) => m.id === sub) : undefined
  const listed = sub && !mine ? mcpCatalog.find((m) => m.id === sub) : undefined
  if (mine || listed) return (
    <>
      <McpDetail m={mine ?? { ...listed!, source: "托管", enabled: 0, connected: false }} installed={!!mine}
        onInstall={() => install(listed!)} onRemove={() => setRemoving(mine!)} />
      <AlertDialog open={!!removing} onOpenChange={(o) => !o && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>卸载 {removing?.name}？</AlertDialogTitle>
            <AlertDialogDescription>它的 {removing?.tools} 个工具会立刻对 Agent 关闭，已授权的账号连接也会撤销。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => { setInstalled((a) => a.filter((x) => x.id !== removing!.id)); toast(`已卸载 ${removing!.name}`); setRemoving(null); location.hash = "mcps" }}>卸载</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
  const catalog = mcpCatalog.filter((m) => !installed.some((i) => i.id === m.id) && (m.name + m.desc).toLowerCase().includes(q.toLowerCase()))

  return (
    <Tabs defaultValue="yours" className="gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <TabsList>
          <TabsTrigger value="yours" className="gap-1.5 px-3">已接入<span className="text-muted-foreground tabular-nums">{installed.length}</span></TabsTrigger>
          <TabsTrigger value="catalog" className="px-3">可接入</TabsTrigger>
        </TabsList>
      </div>

      <TabsContent value="yours" className="flex flex-col gap-4">
        {installed.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon"><Server /></EmptyMedia>
              <EmptyTitle>还没有安装 MCP</EmptyTitle>
              <EmptyDescription>去「可接入」里找一个。</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ListTable>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-full">服务</TableHead>
                <TableHead className="hidden md:table-cell">来源</TableHead>
                <TableHead className="hidden sm:table-cell">状态</TableHead>
                <TableHead className="w-8" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {installed.map((m) => (
                <TableRow key={m.id} className="cursor-pointer" onClick={() => openDetail("mcps", m.id)}>
                  <TableCell className="max-w-0"><NameCell media={<LogoTile>{m.name.slice(0, 1)}</LogoTile>} title={m.name} sub={m.desc} /></TableCell>
                  <TableCell className="hidden md:table-cell">{m.source}</TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <div className="flex items-center gap-1">
                      {m.connected ? <StatusBadge tone="ok">已连接</StatusBadge> : <StatusBadge tone="warn">未连接</StatusBadge>}
                      <Badge variant="secondary" className="tabular-nums">{m.enabled}/{m.tools} 工具</Badge>
                    </div>
                  </TableCell>
                  <TableCell>
                    <RowMenu items={[
                      { label: "查看详情", onSelect: () => openDetail("mcps", m.id) },
                      { label: "选择工具" },
                      { label: m.connected ? "重新连接" : "连接" },
                      "separator",
                      { label: "卸载", destructive: true, onSelect: () => setRemoving(m) },
                    ]} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </ListTable>
        )}
      </TabsContent>

      <TabsContent value="catalog" className="flex flex-col gap-4">
        <InputGroup className="w-full sm:w-72">
          <InputGroupInput data-search value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜索 MCP 服务" />
          <InputGroupAddon><Search /></InputGroupAddon>
        </InputGroup>
        <ListTable>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="w-full">服务</TableHead>
              <TableHead className="hidden md:table-cell">工具</TableHead>
              <TableHead />
              <TableHead className="w-8" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {catalog.map((m) => (
              <TableRow key={m.id} className="cursor-pointer" onClick={() => openDetail("mcps", m.id)}>
                <TableCell className="max-w-0"><NameCell media={<LogoTile>{m.name.slice(0, 1)}</LogoTile>} title={m.name} sub={m.desc} /></TableCell>
                <TableCell className="hidden md:table-cell tabular-nums">{m.tools} 个</TableCell>
                <TableCell onClick={(e) => e.stopPropagation()}>
                  <Button size="icon" variant="outline" aria-label={`安装 ${m.name}`} onClick={() => install(m)}><Plus /></Button>
                </TableCell>
                <TableCell><RowMenu items={[{ label: "查看详情", onSelect: () => openDetail("mcps", m.id) }]} /></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </ListTable>
      </TabsContent>

      <AlertDialog open={!!removing} onOpenChange={(o) => !o && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>卸载 {removing?.name}？</AlertDialogTitle>
            <AlertDialogDescription>它的 {removing?.tools} 个工具会立刻对 Agent 关闭，已授权的账号连接也会撤销。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => { setInstalled((a) => a.filter((x) => x.id !== removing!.id)); toast(`已卸载 ${removing!.name}`); setRemoving(null) }}>卸载</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={custom} onOpenChange={setCustom}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Server className="size-4" />添加自定义 MCP</DialogTitle>
            <DialogDescription>按地址注册一个服务器。安装只是记录选择，在连接并审核工具之前不会开放任何工具。</DialogDescription>
          </DialogHeader>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="m-name">名称</FieldLabel>
              <Input id="m-name" placeholder="内部 CRM" />
            </Field>
            <Field>
              <FieldLabel htmlFor="m-url">服务器地址</FieldLabel>
              <Input id="m-url" type="url" placeholder="https://mcp.example.com/sse" className="font-mono" />
              <FieldDescription>支持 SSE 和 Streamable HTTP。</FieldDescription>
            </Field>
          </FieldGroup>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCustom(false)}>取消</Button>
            <Button onClick={() => { setCustom(false); toast("已注册，等待安装") }}>注册</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Tabs>
  )
}

type Mcp = (typeof mcpInstalled)[number]
type Tool = { name: string; label: string; desc: string; access: "read" | "write" | "delete"; confirm: boolean }

// A server's tools, made up from its name and count (demo data): about half read, the rest
// write, and a delete or two, which always asks first.
const VERBS: [Tool["access"], string, string][] = [
  ["read", "search", "搜索"], ["read", "get", "读取"], ["read", "list", "列出"], ["write", "create", "创建"],
  ["write", "update", "更新"], ["read", "query", "查询"], ["write", "comment", "评论"], ["delete", "delete", "删除"],
]
const NOUNS = ["issue", "project", "page", "comment", "user", "cycle", "label", "event", "release", "document"]
function toolsOf(m: Mcp): Tool[] {
  return Array.from({ length: m.tools }, (_, i) => {
    const [access, verb, zh] = VERBS[i % VERBS.length]
    const noun = NOUNS[Math.floor(i / VERBS.length) % NOUNS.length]
    return { name: `${verb}_${noun}`, label: `${zh} ${noun}`, desc: `${zh}${m.name}里的 ${noun}。`, access, confirm: access !== "read" }
  })
}
const ACCESS = [
  { id: "read", label: "只读", hint: "只读不写，Stevin 直接调用。", dot: "bg-chart-2" },
  { id: "write", label: "写入", hint: "会改动数据：默认每次先问你。", dot: "bg-chart-3" },
  { id: "delete", label: "删除", hint: "删除不能撤销：永远先问你，不能改成自动。", dot: "bg-destructive" },
] as const

// A server's own page (#mcps/linear), as the console's: its tile, name and state, source and
// tool count; the switch and ⋯ (Test, Uninstall) in the head. The connection at the side; the
// tools grouped by what a call costs, each group folding, each tool allowed or not.
function McpDetail({ m, installed, onInstall, onRemove }: { m: Mcp; installed: boolean; onInstall: () => void; onRemove: () => void }) {
  const [on, setOn] = useState(true)
  const [q, setQ] = useState("")
  const [filter, setFilter] = useState("all")
  const tools = toolsOf(m)
  const [allowed, setAllowed] = useState(() => new Set(tools.slice(0, m.enabled).map((t) => t.name)))
  const flip = (name: string, v: boolean) => setAllowed((a) => { const n = new Set(a); if (v) n.add(name); else n.delete(name); return n })
  const shown = tools.filter((t) => (filter === "all" || (filter === "on") === allowed.has(t.name)) && (t.label + t.name).toLowerCase().includes(q.toLowerCase()))
  return (
    <div className="flex flex-col gap-8">
      <DetailHead
        media={m.name.slice(0, 1)}
        title={m.name}
        badge={!installed ? <StatusBadge tone="idle">未安装</StatusBadge> : !on ? <StatusBadge tone="idle">已停用</StatusBadge> : m.connected ? <StatusBadge tone="ok">已连接</StatusBadge> : <StatusBadge tone="warn">未连接</StatusBadge>}
        meta={<><span>{m.source}</span><span>{m.tools} 个工具</span><a href="#mcps" className="hover:text-foreground">主页<ExternalLink className="ml-0.5 inline size-3" /></a></>}
        desc={m.desc}
        actions={installed ? <>
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label="更多操作"><Ellipsis /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-40">
              <DropdownMenuItem onSelect={() => toast(`${m.name} 连接正常`)}>测试连接</DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onSelect={onRemove}>卸载</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Switch checked={on} onCheckedChange={setOn} aria-label={on ? `停用 ${m.name}` : `启用 ${m.name}`} />
        </> : <Button size="sm" onClick={onInstall}><Plus data-icon="inline-start" />安装</Button>}
      />
      {!installed ? (
        <DetailGrid aside={<FactsCard title="概况" rows={[["来源", "托管"], ["工具", `${m.tools} 个`]]} />}>
          <Card>
            <CardHeader><CardTitle>安装后</CardTitle><CardDescription>安装只是记录选择：连接账号、逐个审核工具之前，Stevin 用不到它的任何工具。</CardDescription></CardHeader>
            <CardContent><Button onClick={onInstall}><Plus data-icon="inline-start" />安装 {m.name}</Button></CardContent>
          </Card>
        </DetailGrid>
      ) : (
        <DetailGrid aside={
          <FactsCard title="连接" action={<Button variant="outline" size="sm">{m.connected ? "重新连接" : "连接"}</Button>} rows={[
            ["状态", m.connected ? "已连接" : "未连接"],
            ["账号", m.connected ? "lin@stevin.ai" : "—"],
            ["上次检查", "今天 14:02"],
            ["已审核", `${allowed.size}/${m.tools} 个工具`],
          ]} />
        }>
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Tabs value={filter} onValueChange={setFilter}>
                <TabsList>
                  <TabsTrigger value="all" className="gap-1.5 px-3">全部<span className="text-muted-foreground tabular-nums">{tools.length}</span></TabsTrigger>
                  <TabsTrigger value="on" className="gap-1.5 px-3">已允许<span className="text-muted-foreground tabular-nums">{allowed.size}</span></TabsTrigger>
                  <TabsTrigger value="off" className="gap-1.5 px-3">未允许<span className="text-muted-foreground tabular-nums">{tools.length - allowed.size}</span></TabsTrigger>
                </TabsList>
              </Tabs>
              <InputGroup className="ml-auto w-full sm:w-56">
                <InputGroupInput data-search value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜索工具" />
                <InputGroupAddon><Search /></InputGroupAddon>
                <InputGroupAddon align="inline-end"><Kbd>/</Kbd></InputGroupAddon>
              </InputGroup>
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
                      {g.id !== "delete" && (
                        <CardAction className="flex gap-1">
                          <Button variant="ghost" size="sm" onClick={() => setAllowed((a) => new Set([...a, ...all.map((t) => t.name)]))}>全部允许</Button>
                          <Button variant="ghost" size="sm" onClick={() => setAllowed((a) => new Set([...a].filter((n) => !all.some((t) => t.name === n))))}>全部拒绝</Button>
                        </CardAction>
                      )}
                    </CardHeader>
                    <CollapsibleContent>
                      <CardContent className="border-t pb-1">
                        <p className="py-3 text-xs text-muted-foreground">{g.hint}</p>
                        {rows.map((t) => (
                          <div key={t.name} className="flex items-center gap-4 border-t py-3">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2"><span className="font-medium">{t.label}</span><code className="hidden font-mono text-xs text-muted-foreground sm:inline">{t.name}</code></div>
                              <div className="truncate text-xs text-text-secondary">{t.desc}</div>
                            </div>
                            {t.confirm ? <Badge variant="secondary">需确认</Badge> : <span className="text-xs text-muted-foreground">自动</span>}
                            <Switch checked={allowed.has(t.name)} onCheckedChange={(v) => flip(t.name, v)} aria-label={`允许 ${t.label}`} />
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
