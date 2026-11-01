import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { ListTable, LogoTile, NameCell, RowMenu } from "@/components/page-table"
import { useState } from "react"
import { BookOpen, ChartColumn, Code, Ellipsis, ExternalLink, GitBranch, Globe, MessageSquare, Package, Plus } from "lucide-react"
import { toast } from "sonner"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { StatusBadge } from "@/components/status"
import { DetailGrid, DetailHead, openDetail } from "@/components/detail"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemSeparator, ItemTitle } from "@/components/ui/item"
import { integrations as seed, type Integration } from "@/data"

const ICON = { message: MessageSquare, git: GitBranch, chart: ChartColumn, book: BookOpen, globe: Globe, code: Code, package: Package }
const STATUS = {
  connected: { tone: "ok", label: "已连接" },
  off: { tone: "idle", label: "未连接" },
  error: { tone: "bad", label: "连接异常" },
  deprecated: { tone: "warn", label: "已弃用" },
} as const

// The kinds the console groups integrations by: chat channels, then tools.
const KINDS = [
  { id: "chat", label: "聊天渠道" },
  { id: "tools", label: "工具" },
]
const kindOf = (id: string) => (id === "feishu" || id === "lark" ? "chat" : "tools")

export function IntegrationsPage({ sub }: { sub?: string }) {
  const [items, setItems] = useState(seed)
  const [connecting, setConnecting] = useState<Integration | null>(null)
  const [disconnecting, setDisconnecting] = useState<Integration | null>(null)
  const [view, setView] = useState("yours")
  const set = (id: string, status: Integration["status"]) => setItems((all) => all.map((i) => (i.id === id ? { ...i, status } : i)))
  const shown = sub ? items.find((i) => i.id === sub) : undefined

  // The confirm dialogs stay with the page, so the list and the second-level page share them.
  const dialogs = (
    <>
      <AlertDialog open={!!disconnecting} onOpenChange={(o) => !o && setDisconnecting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>断开 {disconnecting?.name}？</AlertDialogTitle>
            <AlertDialogDescription>断开后 Stevin 不再能用它的 {disconnecting?.caps} 项能力，依赖它的自动化会暂停。凭据会从服务器删除。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => { set(disconnecting!.id, "off"); toast(`已断开 ${disconnecting!.name}`); setDisconnecting(null) }}>断开连接</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={!!connecting} onOpenChange={(o) => !o && setConnecting(null)}>
        <DialogContent>
          {connecting && (
            <>
              <DialogHeader>
                <DialogTitle>连接 {connecting.name}</DialogTitle>
                <DialogDescription>{connecting.desc}</DialogDescription>
              </DialogHeader>
              {connecting.id === "lark" && (
                <Alert><AlertDescription>这个工作区已经连了飞书。飞书和 Lark 只能留一个——要换的话请先断开飞书。</AlertDescription></Alert>
              )}
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="c-id">App ID</FieldLabel>
                  <Input id="c-id" placeholder="cli_…" autoComplete="off" />
                </Field>
                <Field>
                  <FieldLabel htmlFor="c-secret">App Secret</FieldLabel>
                  <Input id="c-secret" type="password" placeholder="来自开发者后台" autoComplete="new-password" />
                  <FieldDescription>只保存在服务器上，永远不会回传到浏览器。</FieldDescription>
                </Field>
                <Button variant="link" className="w-fit px-0">还没有应用？创建一个<ExternalLink data-icon="inline-end" /></Button>
              </FieldGroup>
              <DialogFooter>
                <Button variant="outline" onClick={() => setConnecting(null)}>取消</Button>
                <Button onClick={() => { set(connecting.id, "connected"); setConnecting(null); toast(`${connecting.name} 已连接`) }}>连接</Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
  if (shown) return <><IntegrationDetail i={shown} onConnected={() => { set(shown.id, "connected"); toast(`${shown.name} 已连接`) }} onConnect={() => setConnecting(shown)} onDisconnect={() => setDisconnecting(shown)} />{dialogs}</>

  return (
    <div className="flex flex-col gap-4">
      {/* Yours (connected) and Discover, then each kind of integration under its heading. */}
      <Tabs value={view} onValueChange={setView}>
        <TabsList>
          <TabsTrigger value="yours" className="gap-1.5 px-3">已接入<span className="text-muted-foreground tabular-nums">{items.filter((i) => i.status !== "off").length}</span></TabsTrigger>
          <TabsTrigger value="discover" className="gap-1.5 px-3">可接入<span className="text-muted-foreground tabular-nums">{items.filter((i) => i.status === "off").length}</span></TabsTrigger>
        </TabsList>
      </Tabs>
      {KINDS.map((k) => {
        const rows = items.filter((i) => kindOf(i.id) === k.id && (view === "yours" ? i.status !== "off" : i.status === "off"))
        if (!rows.length) return null
        return (
          <section key={k.id} className="flex flex-col gap-2">
            <h2 className="flex items-center gap-2 text-base font-medium">{k.label}<Badge variant="secondary" className="rounded-full tabular-nums">{rows.length}</Badge></h2>
            <ListTable>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-full">集成</TableHead>
                  <TableHead className="hidden sm:table-cell">状态</TableHead>
                  <TableHead />
                  <TableHead className="w-8" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((i) => {
                  const Icon = ICON[i.icon]
                  const s = STATUS[i.status]
                  return (
                    <TableRow key={i.id} className="cursor-pointer" onClick={() => openDetail("integrations", i.id)}>
                      <TableCell className="max-w-0"><NameCell media={<LogoTile><Icon /></LogoTile>} title={i.name} sub={i.desc} /></TableCell>
                      <TableCell className="hidden sm:table-cell">
                        <div className="flex items-center gap-1">
                          <StatusBadge tone={s.tone}>{s.label}</StatusBadge>
                          {i.status === "connected" && <Badge variant="secondary">{i.caps} 项能力</Badge>}
                        </div>
                      </TableCell>
                      <TableCell onClick={(e) => e.stopPropagation()}>
                        {i.status === "off" ? (
                          <Button size="icon" variant="outline" aria-label={`连接 ${i.name}`} onClick={() => setConnecting(i)}><Plus /></Button>
                        ) : i.status === "error" ? (
                          <Button size="sm" variant="outline" onClick={() => setConnecting(i)}>重新连接</Button>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        <RowMenu items={[
                          { label: "查看详情", onSelect: () => openDetail("integrations", i.id) },
                          ...(i.status === "connected" ? ["separator" as const, { label: "断开连接", destructive: true, onSelect: () => setDisconnecting(i) }] : []),
                        ]} />
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </ListTable>
          </section>
        )
      })}

      {dialogs}
    </div>
  )
}

// What each provider lets Stevin do, as the console lists it once it is connected (the first
// `caps` of these; a missing grant shows its own Grant link).
const CAPS: Record<string, [string, string][]> = {
  feishu: [["收发消息", "在群聊和单聊里接收请求、回复结果"], ["读取日程", "查看忙闲和会议安排"], ["管理日程", "创建和改期会议"], ["读写云文档", "读取和创建文档、表格"], ["管理多维表格", "读写记录和字段"], ["创建任务", "建任务并指派给成员"], ["识别团队成员", "按姓名找到同事"], ["回顾未读消息", "汇总群里的未读"], ["上传文件", "把生成的文件发到会话"]],
  github: [["读取仓库", "代码、提交和分支"], ["处理 issue", "评论、打标签、关闭"], ["处理 pull request", "评审和评论"], ["读取 Actions", "查看工作流运行结果"]],
  langfuse: [["读取运行记录", "trace 和 observation"], ["写入评估分数", "给运行打分"]],
}
const capsOf = (i: Integration): [string, string][] => (CAPS[i.id] ?? [[i.name, i.desc]]).slice(0, i.caps)

// An integration's own page (#integrations/feishu), as the console's: its tile, name and state,
// what it is; not connected, the page is where you connect it; connected, what it lets
// Stevin do (each capability granted or waiting for a grant), and Disconnect behind ⋯.
function IntegrationDetail({ i, onConnect, onConnected, onDisconnect }: { i: Integration; onConnect: () => void; onConnected: () => void; onDisconnect: () => void }) {
  const Icon = ICON[i.icon]
  const s = STATUS[i.status]
  const caps = capsOf(i)
  return (
    <div className="flex flex-col gap-8">
      <DetailHead
        media={<Icon />}
        title={i.name}
        badge={<StatusBadge tone={s.tone}>{s.label}</StatusBadge>}
        desc={i.desc}
        actions={i.status === "off" ? undefined : <>
          {i.status === "error" && <Button size="sm" variant="outline" onClick={onConnect}>重新连接</Button>}
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label="更多操作"><Ellipsis /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-40">
              <DropdownMenuItem onSelect={onConnect}>重新连接</DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onSelect={onDisconnect}>断开连接</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </>}
      />
      {i.status === "off" ? (
        <DetailGrid>
          <Card>
            <CardHeader>
              <CardTitle>连接 {i.name}</CardTitle>
              <CardDescription>填上开发者后台里的应用凭据，连接后 Stevin 就能用它的 {i.caps} 项能力。</CardDescription>
            </CardHeader>
            <CardContent>
              <FieldGroup className="max-w-md">
                <Field>
                  <FieldLabel htmlFor="d-id">App ID</FieldLabel>
                  <Input id="d-id" placeholder="cli_…" autoComplete="off" />
                </Field>
                <Field>
                  <FieldLabel htmlFor="d-secret">App Secret</FieldLabel>
                  <Input id="d-secret" type="password" placeholder="来自开发者后台" autoComplete="new-password" />
                  <FieldDescription>只保存在服务器上，永远不会回传到浏览器。</FieldDescription>
                </Field>
                <div className="flex items-center gap-3">
                  <Button onClick={onConnected}>连接</Button>
                  <Button variant="link" className="px-0">还没有应用？创建一个<ExternalLink data-icon="inline-end" /></Button>
                </div>
              </FieldGroup>
            </CardContent>
          </Card>
        </DetailGrid>
      ) : (
        <DetailGrid>
          {i.status === "deprecated" && <Alert><AlertDescription>这个集成已弃用，请改到 MCP 页面安装 {i.name}。已有连接在断开前可继续使用。</AlertDescription></Alert>}
          <Card>
            <CardHeader>
              <CardTitle>能力</CardTitle>
              <CardDescription>Stevin 通过 {i.name} 能做的事。缺授权的那项要到 {i.name} 的管理后台开通。</CardDescription>
              <CardAction><Badge variant="secondary" className="tabular-nums">{caps.length - (i.status === "error" ? 1 : 0)}/{caps.length} 已授权</Badge></CardAction>
            </CardHeader>
            <CardContent>
              <ItemGroup className="gap-0">
                {caps.map(([t, d], n) => {
                  const missing = i.status === "error" && n === caps.length - 1
                  return (
                    <div key={t}>
                      {n > 0 && <ItemSeparator className="my-0" />}
                      <Item size="sm" className="px-0">
                        <span className={missing ? "size-2 rounded-full bg-chart-3" : "size-2 rounded-full bg-chart-2"} aria-hidden="true" />
                        <ItemContent><ItemTitle>{t}</ItemTitle><ItemDescription>{d}</ItemDescription></ItemContent>
                        <ItemActions>{missing ? <Button size="sm">去授权<ExternalLink data-icon="inline-end" /></Button> : <span className="text-xs text-muted-foreground">已授权</span>}</ItemActions>
                      </Item>
                    </div>
                  )
                })}
              </ItemGroup>
            </CardContent>
          </Card>
        </DetailGrid>
      )}
    </div>
  )
}
