import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { useDemo } from "@/demo"
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { FillerRows, ListTable, ListToolbar, LogoTile, NameCell, NoMatch, RowMenu, TablePager, usePaged } from "@/components/page-table"
import { useState } from "react"
import { BookOpen, ChartColumn, Code, ExternalLink, GitBranch, Globe, MessageSquare, Package, Plug, RefreshCw, Unplug } from "lucide-react"
import { toast } from "sonner"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { StatusBadge } from "@/components/status"
import { DetailHead, DetailIntro, HeadMore, HeadState, openDetail } from "@/components/detail"
import { Card, CardContent } from "@/components/ui/card"
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu"
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item"
import { integrations as seed, type Integration } from "@/data"
import { tr } from "@/i18n"

const ICON = { message: MessageSquare, git: GitBranch, chart: ChartColumn, book: BookOpen, globe: Globe, code: Code, package: Package }
const STATUS = {
  connected: { tone: "ok", label: tr("已连接") },
  off: { tone: "idle", label: tr("未连接") },
  error: { tone: "bad", label: tr("连接异常") },
  deprecated: { tone: "warn", label: tr("已弃用") },
} as const

export function IntegrationsPage({ sub }: { sub?: string }) {
  const { fresh } = useDemo()
  const [items, setItems] = useState(() => (fresh ? seed.map((i) => ({ ...i, status: "off" as const })) : seed))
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
            <AlertDialogTitle>{tr("断开 {0}？", [disconnecting?.name])}</AlertDialogTitle>
            <AlertDialogDescription>{tr("断开后 Stevin 不再能用它的 {0} 项能力，依赖它的自动化会暂停。凭据会从服务器删除。", [disconnecting?.caps])}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tr("取消")}</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => { set(disconnecting!.id, "off"); toast(tr("已断开 {0}", [disconnecting!.name])); setDisconnecting(null) }}>{tr("断开连接")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={!!connecting} onOpenChange={(o) => !o && setConnecting(null)}>
        <DialogContent>
          {connecting && (
            <>
              <DialogHeader>
                <DialogTitle>{tr("连接 {0}", [connecting.name])}</DialogTitle>
                <DialogDescription>{connecting.desc}</DialogDescription>
              </DialogHeader>
              {connecting.id === "lark" && (
                <Alert><AlertDescription>{tr("这个工作区已经连了飞书。飞书和 Lark 只能留一个——要换的话请先断开飞书。")}</AlertDescription></Alert>
              )}
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="c-id">App ID</FieldLabel>
                  <Input id="c-id" placeholder="cli_…" autoComplete="off" />
                </Field>
                <Field>
                  <FieldLabel htmlFor="c-secret">App Secret</FieldLabel>
                  <Input id="c-secret" type="password" placeholder={tr("来自开发者后台")} autoComplete="new-password" />
                  <FieldDescription>{tr("只保存在服务器上，永远不会回传到浏览器。")}</FieldDescription>
                </Field>
                <Button variant="link" className="w-fit px-0">{tr("还没有应用？创建一个")}<ExternalLink data-icon="inline-end" /></Button>
              </FieldGroup>
              <DialogFooter>
                <Button variant="outline" onClick={() => setConnecting(null)}>{tr("取消")}</Button>
                <Button onClick={() => { set(connecting.id, "connected"); setConnecting(null); toast(tr("{0} 已连接", [connecting.name])) }}>{tr("连接")}</Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
  const yours = (i: Integration) => i.status !== "off"
  const rows = items.filter((i) => (view === "yours") === yours(i))
  const paged = usePaged(rows, view)
  if (shown) return <><IntegrationDetail i={shown} onConnected={() => { set(shown.id, "connected"); toast(tr("{0} 已连接", [shown.name])) }} onConnect={() => setConnecting(shown)} onDisconnect={() => setDisconnecting(shown)} />{dialogs}</>

  return (
    <div className="flex flex-col gap-4">
      <ListToolbar value={view} onValueChange={setView} tabs={[
        { value: "yours", label: tr("已接入"), count: items.filter(yours).length },
        { value: "discover", label: tr("可接入"), count: items.filter((i) => !yours(i)).length },
      ]} />
      {view === "yours" && rows.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon"><Plug /></EmptyMedia>
            <EmptyTitle>{tr("还没有接入任何集成")}</EmptyTitle>
            <EmptyDescription>{tr("先接入飞书或 Lark：Stevin 在那里接收请求、回复结果。其他工具之后随时可以加。")}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent><Button size="sm" onClick={() => setView("discover")}>{tr("查看可接入的集成")}</Button></EmptyContent>
        </Empty>
      ) : rows.length ? (
        <ListTable>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>{tr("名称")}</TableHead>
              <TableHead className="hidden w-20 md:table-cell">{tr("能力")}</TableHead>
              <TableHead className="w-36">{tr("状态")}</TableHead>
              <TableHead className="w-12" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {paged.rows.map((i) => {
              const Icon = ICON[i.icon]
              const s = STATUS[i.status]
              return (
                <TableRow key={i.id} className="cursor-pointer" onClick={() => openDetail("integrations", i.id)}>
                  <TableCell className="max-w-0"><NameCell media={<LogoTile><Icon /></LogoTile>} title={i.name} sub={i.desc} /></TableCell>
                  <TableCell className="hidden md:table-cell tabular-nums">{tr("{0} 项", [i.caps])}</TableCell>
                  <TableCell onClick={(e) => yours(i) || e.stopPropagation()}>
                    {yours(i) ? <StatusBadge tone={s.tone}>{s.label}</StatusBadge> : <Button size="sm" variant="outline" onClick={() => setConnecting(i)}>{tr("连接")}</Button>}
                  </TableCell>
                  <TableCell>
                    <RowMenu items={[
                      { label: tr("查看详情"), onSelect: () => openDetail("integrations", i.id) },
                      ...(yours(i) ? [{ label: tr("重新连接"), onSelect: () => setConnecting(i) }, "separator" as const, { label: tr("断开连接"), destructive: true, onSelect: () => setDisconnecting(i) }] : [{ label: tr("连接"), onSelect: () => setConnecting(i) }]),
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

      {dialogs}
    </div>
  )
}

// What each provider lets Stevin do, as the console lists it once it is connected (the first
// `caps` of these; a missing grant shows its own Grant link).
const CAPS: Record<string, [string, string][]> = {
  feishu: [[tr("收发消息"), tr("在群聊和单聊里接收请求、回复结果")], [tr("读取日程"), tr("查看忙闲和会议安排")], [tr("管理日程"), tr("创建和改期会议")], [tr("读写云文档"), tr("读取和创建文档、表格")], [tr("管理多维表格"), tr("读写记录和字段")], [tr("创建任务"), tr("建任务并指派给成员")], [tr("识别团队成员"), tr("按姓名找到同事")], [tr("回顾未读消息"), tr("汇总群里的未读")], [tr("上传文件"), tr("把生成的文件发到会话")]],
  github: [[tr("读取仓库"), tr("代码、提交和分支")], [tr("处理 issue"), tr("评论、打标签、关闭")], [tr("处理 pull request"), tr("评审和评论")], [tr("读取 Actions"), tr("查看工作流运行结果")]],
  langfuse: [[tr("读取运行记录"), tr("trace 和 observation")], [tr("写入评估分数"), tr("给运行打分")]],
}
const capsOf = (i: Integration): [string, string][] => (CAPS[i.id] ?? [[i.name, i.desc]]).slice(0, i.caps)

// A block of the page: its heading (and a count beside it, a line under it, something at its
// right) above its card.
function PageBlock({ title, count, description, action, children }: { title: string; count?: number; description?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h3 className="flex items-center gap-2 text-base font-medium">{title}{count !== undefined && <Badge variant="outline" className="rounded-full font-normal tabular-nums">{count}</Badge>}</h3>
          {description && <p className="text-xs text-muted-foreground">{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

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
        // The same head as every second-level page: its state a dot in the meta line, then ⋯
        // (重新连接 also sits on the 连接 card when the connection fails).
        meta={<><HeadState tone={s.tone}>{s.label}</HeadState><span>{tr("{0} 项能力", [i.caps])}</span></>}
        actions={i.status === "off" ? undefined : <>
          <HeadMore>
            <DropdownMenuItem onSelect={onConnect}><RefreshCw />{tr("重新连接")}</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={onDisconnect}><Unplug />{tr("断开连接")}</DropdownMenuItem>
          </HeadMore>
        </>}
      />
      <DetailIntro>{i.desc}</DetailIntro>
      {/* As other products' integration pages: each block a heading above its card, the
          card a list of rows with hairlines between them. */}
      {i.status === "off" ? (
        <PageBlock title={tr("连接 {0}", [i.name])} description={tr("填上开发者后台里的应用凭据，连接后 Stevin 就能用它的 {0} 项能力。", [i.caps])}>
          <Card>
            <CardContent>
              <FieldGroup className="max-w-md">
                <Field>
                  <FieldLabel htmlFor="d-id">App ID</FieldLabel>
                  <Input id="d-id" placeholder="cli_…" autoComplete="off" />
                </Field>
                <Field>
                  <FieldLabel htmlFor="d-secret">App Secret</FieldLabel>
                  <Input id="d-secret" type="password" placeholder={tr("来自开发者后台")} autoComplete="new-password" />
                  <FieldDescription>{tr("只保存在服务器上，永远不会回传到浏览器。")}</FieldDescription>
                </Field>
                <div className="flex items-center gap-3">
                  <Button onClick={onConnected}>{tr("连接")}</Button>
                  <Button variant="link" className="px-0">{tr("还没有应用？创建一个")}<ExternalLink data-icon="inline-end" /></Button>
                </div>
              </FieldGroup>
            </CardContent>
          </Card>
        </PageBlock>
      ) : <>
        {i.status === "deprecated" && <Alert><AlertDescription>{tr("这个集成已弃用，请改到 MCP 页面安装 {0}。已有连接在断开前可继续使用。", [i.name])}</AlertDescription></Alert>}
        <PageBlock title={tr("连接|卡片")}>
          <Card className="py-0">
            <Item className="rounded-none px-5 py-4">
              <ItemMedia variant="icon" className="size-10 rounded-full bg-sidebar [&_svg]:size-5"><Icon /></ItemMedia>
              <ItemContent>
                <ItemTitle>{tr("{0} 应用", [i.name])}</ItemTitle>
                <ItemDescription className="flex items-center gap-1.5"><HeadState tone={s.tone}>{s.label}</HeadState><span aria-hidden="true">·</span><span className="font-mono">cli_a5f2…9c1e</span></ItemDescription>
              </ItemContent>
              {i.status === "error" && <ItemActions><Button variant="outline" onClick={onConnect}><RefreshCw data-icon="inline-start" />{tr("重新连接")}</Button></ItemActions>}
            </Item>
          </Card>
        </PageBlock>
        <PageBlock title={tr("能力")} count={caps.length} description={tr("Stevin 通过 {0} 能做的事。缺授权的那项要到 {0} 的管理后台开通。", [i.name])}
          action={<span className="text-xs text-muted-foreground tabular-nums">{tr("{0}/{1} 已授权", [caps.length - (i.status === "error" ? 1 : 0), caps.length])}</span>}>
          <Card className="py-0">
            <ItemGroup className="gap-0">
              {caps.map(([t, d], n) => {
                const missing = i.status === "error" && n === caps.length - 1
                return (
                  <Item key={t} className="rounded-none border-x-0 border-b-0 border-t-border px-5 py-4 first:border-t-transparent">
                    <ItemContent><ItemTitle>{t}</ItemTitle><ItemDescription>{d}</ItemDescription></ItemContent>
                    <ItemActions>{missing ? <Button>{tr("去授权")}<ExternalLink data-icon="inline-end" /></Button> : <HeadState tone="ok">{tr("已授权")}</HeadState>}</ItemActions>
                  </Item>
                )
              })}
            </ItemGroup>
          </Card>
        </PageBlock>
      </>}
    </div>
  )
}
