import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useUrlState } from "@/lib/url-state"
import { byName, OpenableTableRow, FillerRows, ListIcons, ListSearch, ListSort, ListTable, ListToolbar, LogoBrand, LogoImg, LogoTile, NameCell, NoMatch, PageEmpty, RowMenu, TablePager, useListTools, usePaged } from "@/components/page-table"
import { useState } from "react"
import { BookOpen, ChartColumn, ChevronRight, CirclePause, CirclePlay, Code, Eye, ExternalLink, GitBranch, MessageSquare, Package, Plug, RefreshCw, TriangleAlert, Unplug } from "lucide-react"
import { toast } from "sonner"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { StatusBadge } from "@/components/status"
import { DetailGrid, DetailHead, HeadMore, openDetail, PageBlock, Prop, SidePanel } from "@/components/detail"
import { Card, CardContent } from "@/components/ui/card"
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Badge } from "@/components/ui/badge"
import { integrations as seed, type Integration } from "@/data"
import { tr } from "@/i18n"
import { CustomizeNav } from "@/components/customize"
import { BRAND_ICONS } from "@/components/brand-icon"
import { LiveIntegrationsPage } from "@/pages/integrations-live"
import { useSession } from "@/session"

const ICON = { message: MessageSquare, git: GitBranch, chart: ChartColumn, book: BookOpen, code: Code, package: Package }
const STATUS = {
  connected: { tone: "ok", label: tr("已连接") },
  off: { tone: "idle", label: tr("未连接") },
  error: { tone: "bad", label: tr("连接异常") },
  deprecated: { tone: "warn", label: tr("已弃用") },
} as const

const isBuiltin = (i: Integration) => i.id === "code_exec"
const stateOf = (i: Integration) => isBuiltin(i) ? { tone: i.status === "off" ? "idle" as const : "ok" as const, label: i.status === "off" ? tr("已停用") : tr("已启用") } : STATUS[i.status]
const logoFallback = (i: Integration, size: "default" | "lg" = "default") => {
  const Icon = ICON[i.icon]
  return BRAND_ICONS[i.id] ? <LogoBrand icon={BRAND_ICONS[i.id]} size={size} /> : <Icon />
}

function IntegrationLogo({ i }: { i: Integration }) {
  return <LogoTile><LogoImg src={i.logo} fallback={logoFallback(i)} /></LogoTile>
}

export function IntegrationsPage({ sub }: { sub?: string }) {
  const { live } = useSession()
  if (live) return <LiveIntegrationsPage sub={sub} />
  return <DemoIntegrationsPage sub={sub} />
}

function DemoIntegrationsPage({ sub }: { sub?: string }) {
  const [items, setItems] = useState(() => seed)
  const [connecting, setConnecting] = useState<Integration | null>(null)
  const [disconnecting, setDisconnecting] = useState<Integration | null>(null)
  const [view, setView] = useUrlState("view", "connected")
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
  const rows = items.filter((i) => (view === "connected") === yours(i))
  const tools = useListTools(rows, (i) => `${i.name} ${i.desc}`, byName((i: Integration) => i.name))
  const paged = usePaged(tools.rows, `${view}|${tools.key}`)
  if (shown) return <><IntegrationDetail i={shown} onConnected={() => { set(shown.id, "connected"); toast(tr("{0} 已连接", [shown.name])) }} onConnect={() => isBuiltin(shown) ? set(shown.id, "connected") : setConnecting(shown)} onDisconnect={() => isBuiltin(shown) ? set(shown.id, "off") : setDisconnecting(shown)} />{dialogs}</>

  return (
    <div className="flex flex-col gap-4">
      <ListToolbar lead={<CustomizeNav current="integrations" />} value={view} onValueChange={setView} tabs={[
        { value: "connected", label: tr("已接入"), count: items.filter(yours).length },
        { value: "available", label: tr("可接入"), count: items.filter((i) => !yours(i)).length },
      ]}>
        <ListIcons>
          <ListSearch value={tools.q} onChange={tools.setQ} label={tr("搜索插件")} />
          <ListSort value={tools.sort} onValueChange={tools.setSort} options={byName((i: Integration) => i.name)} />
        </ListIcons>
      </ListToolbar>
      {view === "connected" && rows.length === 0 ? (
        <PageEmpty icon={<Plug />} title={tr("连接团队工具")} description={tr("连接飞书或 Lark，在聊天中使用 Stevin。")}>
          {items.some((item) => !yours(item)) && <Button variant="secondary" onClick={() => { tools.setQ(""); setView("available") }}>{tr("查看可接入的插件")}</Button>}
        </PageEmpty>
      ) : view === "available" && rows.length === 0 && !tools.searching ? (
        <PageEmpty icon={<Plug />} title={tr("暂无可接入的插件")} description={tr("此工作区目前没有其他可接入的插件。")} />
      ) : tools.rows.length ? (
        <ListTable>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>{tr("名称")}</TableHead>
              <TableHead className="w-36">{tr("状态")}</TableHead>
              <TableHead className="w-12" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {paged.rows.map((i) => {
              const s = stateOf(i)
              return (
                <OpenableTableRow key={i.id} onOpen={() => openDetail("integrations", i.id)}>
                  <TableCell className="max-w-0"><NameCell media={<IntegrationLogo i={i} />} title={i.name} sub={i.status === "error" ? i.issue?.summary : i.desc} /></TableCell>
                  <TableCell onClick={(e) => yours(i) || e.stopPropagation()}>
                    {yours(i) ? <StatusBadge tone={s.tone}>{s.label}</StatusBadge> : <Button size="sm" variant="outline" onClick={() => isBuiltin(i) ? set(i.id, "connected") : setConnecting(i)}>{isBuiltin(i) ? tr("启用") : tr("连接")}</Button>}
                  </TableCell>
                  <TableCell>
                    <RowMenu items={[
                      { label: tr("查看详情"), icon: Eye, onSelect: () => openDetail("integrations", i.id) },
                      ...(isBuiltin(i) ? [{ label: i.status === "off" ? tr("启用") : tr("停用"), icon: i.status === "off" ? CirclePlay : CirclePause, onSelect: () => set(i.id, i.status === "off" ? "connected" : "off") }] : yours(i) ? [{ label: tr("重新连接"), icon: RefreshCw, onSelect: () => setConnecting(i) }, "separator" as const, { label: tr("断开连接"), icon: Unplug, destructive: true, onSelect: () => setDisconnecting(i) }] : [{ label: tr("连接"), icon: Plug, onSelect: () => setConnecting(i) }]),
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

// An integration's own page (/plugins/feishu), as the console's: its tile, name and state,
// what it is; not connected, the page is where you connect it; connected, what it lets
// Stevin do (each capability granted or waiting for a grant), and Disconnect behind ⋯.
function IntegrationDetail({ i, onConnect, onConnected, onDisconnect }: { i: Integration; onConnect: () => void; onConnected: () => void; onDisconnect: () => void }) {
  const [confirmLark, setConfirmLark] = useState(false)
  const s = stateOf(i)
  const caps = capsOf(i)
  const granted = caps.length - (i.status === "error" ? 1 : 0)
  return (
    <div className="flex flex-col gap-8">
      <DetailHead
        media={<LogoImg src={i.logo} fallback={logoFallback(i, "lg")} />}
        title={i.name}
        // The same head as every second-level page: its state, capabilities and App ID in the
        // meta line; 重新连接 when the connection fails, then ⋯.
        meta={<><StatusBadge tone={s.tone}>{s.label}</StatusBadge><span>{tr("{0} 项能力", [i.caps])}</span></>}
        toggle={isBuiltin(i) ? { checked: i.status !== "off", onCheckedChange: (on) => on ? onConnected() : onDisconnect(), label: tr("启用") } : undefined}
        actions={isBuiltin(i) || i.status === "off" ? undefined : <>
          {i.status === "error" && <Button variant="outline" onClick={onConnect}><RefreshCw data-icon="inline-start" />{tr("重新连接")}</Button>}
          <HeadMore>
            <DropdownMenuItem onSelect={onConnect}><RefreshCw />{tr("重新连接")}</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={onDisconnect}><Unplug />{tr("断开连接")}</DropdownMenuItem>
          </HeadMore>
        </>}
      />
      {/* As an automation's page: the main column holds 能力 (or, not connected yet, the form),
          the grey panel at the right what the integration is (简介, its App ID, 能力). */}
      <DetailGrid aside={
        <SidePanel>
          <Prop label={tr("简介")}><span>{i.desc}</span></Prop>
          {!isBuiltin(i) && i.status !== "off" && i.appId && <Prop label="App ID"><span className="font-mono text-xs">{i.appId}</span></Prop>}
          {i.status === "connected" && i.lastUsed && <Prop label={tr("上次使用")}><span>{i.lastUsed}</span></Prop>}
        </SidePanel>
      }>
      {i.status === "off" && !isBuiltin(i) ? (
        <PageBlock title={tr("连接 {0}", [i.name])} description={tr("填上开发者后台里的应用凭据，连接后 Stevin 就能用它的 {0} 项能力。", [i.caps])}>
          {i.id === "lark" && <Alert className="border-warning/30 bg-warning-soft/30 [&>svg]:text-warning">
            <TriangleAlert />
            <AlertDescription>{tr("连接 Lark 会替换当前的飞书工作区，整个组织的对话将改走 Lark。")}</AlertDescription>
          </Alert>}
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
                  <Button onClick={() => i.id === "lark" ? setConfirmLark(true) : onConnected()}>{tr("连接")}</Button>
                  <Button variant="link" className="px-0">{tr("还没有应用？创建一个")}<ExternalLink data-icon="inline-end" /></Button>
                </div>
              </FieldGroup>
            </CardContent>
          </Card>
        </PageBlock>
      ) : <>
        {i.status === "deprecated" && <Alert><AlertDescription>{tr("这个插件已弃用，请改到 MCP 页面安装 {0}。已有连接在断开前可继续使用。", [i.name])}</AlertDescription></Alert>}
        {i.status === "error" && (
          <Alert variant="destructive" className="border-destructive/30 bg-destructive/5 px-3 py-3 dark:bg-destructive/10">
            <TriangleAlert />
            <AlertTitle>{tr("连接异常")}{i.issue && <>{" "}<span className="ml-2 text-xs font-normal text-muted-foreground">{tr("{0} 起", [i.issue.since])}</span></>}</AlertTitle>
            <AlertDescription className="!text-foreground/80">{i.issue?.summary ?? tr("最近一次检查失败，重新连接后再试。")}</AlertDescription>
            <div className="col-start-2 mt-2 flex flex-wrap gap-2">
              <Button size="sm" variant="outline">{tr("去授权")}<ExternalLink data-icon="inline-end" /></Button>
              <Button size="sm" variant="ghost" onClick={onConnect}><RefreshCw data-icon="inline-start" />{tr("重新连接")}</Button>
            </div>
          </Alert>
        )}
        {/* 能力 as an MCP tool group (and a permissions group): a 48-tall grey row (⌄, 能力, the count,
            how many are granted at the right), folded until clicked; what it means is the first
            line when open, then one 48-tall line per capability. */}
        <Collapsible asChild defaultOpen>
          <Card className="gap-0 py-0">
            <CollapsibleTrigger className="group/caps flex h-12 w-full items-center gap-2 bg-muted/30 px-5 text-left text-sm font-medium hover:bg-muted/60">
              <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-data-[state=open]/caps:rotate-90" />
              {tr("能力")}
              <Badge variant="outline" className="rounded-full font-normal tabular-nums">{caps.length}</Badge>
              <span className="ml-auto text-xs font-normal text-muted-foreground tabular-nums">{isBuiltin(i) ? s.label : tr("{0}/{1} 已授权", [granted, caps.length])}</span>
            </CollapsibleTrigger>
            <CollapsibleContent>
              <p className="border-t py-2.5 pr-5 pl-11 text-xs text-muted-foreground">{isBuiltin(i) ? i.desc : tr("Stevin 通过 {0} 能做的事。缺授权的那项要到 {0} 的管理后台开通。", [i.name])}</p>
              {caps.map(([t, d], n) => {
                const missing = i.status === "error" && n === caps.length - 1
                return (
                  <div key={t} className="flex h-12 items-center gap-3 border-t pr-5 pl-11 text-sm">
                    <span className="shrink-0">{t}</span>
                    <span className="min-w-0 truncate text-muted-foreground">{d}</span>
                    <span className="ml-auto shrink-0">{missing ? <Button size="sm">{tr("去授权")}<ExternalLink data-icon="inline-end" /></Button> : <StatusBadge tone={isBuiltin(i) ? s.tone : "ok"}>{isBuiltin(i) ? s.label : tr("已授权")}</StatusBadge>}</span>
                  </div>
                )
              })}
            </CollapsibleContent>
          </Card>
        </Collapsible>
        {i.status === "connected" && i.recentCalls && (
          <PageBlock title={tr("最近调用")} count={i.recentCalls.length}>
            <Card>
              <CardContent className="divide-y">
                {i.recentCalls.slice(0, 3).map((call) => (
                  <div key={`${call.time}-${call.taskId ?? call.title}`} className="flex items-center justify-between gap-4 py-3">
                    {call.taskId ? <a href={`/activity/${call.taskId}`} className="min-w-0 truncate hover:underline">{call.title}</a> : <span className="min-w-0 truncate">{call.title}</span>}
                    <time className="shrink-0 text-xs text-muted-foreground">{call.time}</time>
                  </div>
                ))}
              </CardContent>
            </Card>
          </PageBlock>
        )}
      </>}
      </DetailGrid>
      <AlertDialog open={confirmLark} onOpenChange={setConfirmLark}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tr("替换飞书工作区？")}</AlertDialogTitle>
            <AlertDialogDescription>{tr("确认后，当前飞书工作区将断开，整个组织的对话会改由 Lark 接收。")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tr("取消")}</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={onConnected}>{tr("替换飞书并连接 Lark")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
