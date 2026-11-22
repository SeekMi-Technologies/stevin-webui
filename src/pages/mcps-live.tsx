// The MCP page on core's data. The list is what is installed (GET /api/resources, names and
// summaries from the directory) and what can be (GET /api/resources/catalog); a server's own
// page reads GET /api/resources/{id} and drives install, connect (OAuth link or typed key),
// test, the tool review (an EXACT approved set, PUT .../tools), enable/disable and uninstall.
import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { ChevronDown, ExternalLink, Eye, Info, Plug, PlugZap, Plus, RefreshCw, Server, Trash2, TriangleAlert } from "lucide-react"
import { toast } from "sonner"

import { CustomizeNav, scrollToAvailable, useCustomizeCounts } from "@/components/customize"
import { Block, DetailGrid, DetailHead, HeadMore, openDetail, useListed, Prop, SidePanel } from "@/components/detail"
import { McpListEmpty } from "@/components/mcp-list-empty"
import { MenuSelect } from "@/components/menu-select"
import { byName, InlineEmpty, ItemCard, ItemGrid, ItemRow, ListIcons, ListSearch, ListSection, ListSort, ListToolbar, LogoImg, LogoTile, NoMatch, PageEmpty, RowMenu, useListTools } from "@/components/page-table"
import { StatusBadge } from "@/components/status"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { tr } from "@/i18n"
import { api, ApiError, errorText } from "@/lib/api"
import { mcpsCatalogQuery, mcpsInstalledQuery } from "@/lib/customize-queries"
import { ACCESS, mcpNameFromUrl, mcpNote, mcpState, SOURCE_LABEL, type CatalogEntry, type CatalogPage, type McpDetail, type McpSession } from "@/lib/mcps"
import { navigate, urlOf } from "@/lib/router"
import { useNavigationGuard } from "@/components/draft-guard"
import { cn } from "@/lib/utils"
import { useSession } from "@/session"
import { ListSkeleton, LoadError } from "@/components/page-table"
import { DetailSkeleton } from "@/components/detail"

const path = (id: string) => `/api/resources/${encodeURIComponent(id)}`

function Logo({ src, title, size }: { src?: string; title: string; size?: "default" | "lg" }) {
  return <LogoTile size={size}><LogoImg src={src} size={size} fallback={title.trim().slice(0, 1).toUpperCase() || <Server />} /></LogoTile>
}

export function LiveMcpsPage({ sub }: { sub?: string }) {
  if (sub) return <LiveMcp key={sub} id={sub} />
  return <LiveMcpList />
}

function LiveMcpList() {
  const { can } = useSession()
  const write = can("resources:write")
  const queries = useQueryClient()
  const [expanded, setExpanded] = React.useState({ installed: false, available: false })
  const [custom, setCustom] = React.useState(false)
  const [q, setQ] = React.useState("")
  const installed = useQuery(mcpsInstalledQuery)
  // The directory searches server-side; installed rows take their summary and logo from it.
  const catalog = useQuery(mcpsCatalogQuery("curated"))
  const search = useQuery({
    queryKey: ["mcps", "catalog", "curated", q],
    queryFn: () => api<CatalogPage>(`/api/resources/catalog?source=curated&q=${encodeURIComponent(q)}`),
    enabled: !!q,
  })
  // Custom registrations nobody holds installed (an undone install): offered beside the
  // directory, where they can be installed again or forgotten for good.
  const registered = useQuery(mcpsCatalogQuery("custom"))
  const counts = useCustomizeCounts()
  const known = new Map([...(catalog.data?.entries ?? []), ...(registered.data?.entries ?? [])].map((e) => [e.resource_id, e]))
  type Row = { id: string; title: string; summary: string; source: string; logo?: string; homepage?: string; detail?: string; status: CatalogEntry["status"]; connected: boolean; installed: boolean }
  const mine: Row[] = (installed.data?.resources ?? []).map((r) => ({ id: r.resource_id, title: r.title, summary: known.get(r.resource_id)?.summary ?? "", source: r.source, logo: known.get(r.resource_id)?.logo, homepage: known.get(r.resource_id)?.homepage, detail: r.detail, status: r.status, connected: r.connected, installed: true }))
  const ids = new Set(mine.map((r) => r.id))
  const available = (entries: Iterable<CatalogEntry>): Row[] => [...entries]
    .filter((e) => !ids.has(e.resource_id) && e.status === "not_installed")
    .map((e) => ({ id: e.resource_id, title: e.title || e.name, summary: e.summary, source: e.source, logo: e.logo, homepage: e.homepage, status: e.status, connected: false, installed: false }))
  const offered = available(known.values())
  const matches = q ? available([...(search.data?.entries ?? []), ...(registered.data?.entries ?? [])]) : offered
  const rows = [...mine, ...matches]
  const tools = useListTools<Row>(rows, (r) => `${r.title} ${r.summary}`, byName((r: Row) => r.title))
  const installedRows = tools.rows.filter((r) => r.installed)
  const availableRows = tools.rows.filter((r) => !r.installed)
  const keyword = tools.q.trim()
  React.useEffect(() => {
    const timer = setTimeout(() => setQ(keyword), 250)
    return () => clearTimeout(timer)
  }, [keyword])
  useListed("mcps", tools.rows.map((r) => urlOf(`mcps/${r.id}`)))
  const currentCatalog = keyword ? search : catalog
  const catalogLoading = catalog.isPending || registered.isPending
  const searchLoading = keyword !== q || (!!keyword && search.isPending)
  const catalogFailed = !!(currentCatalog.error || registered.error ||
    currentCatalog.data?.errors.length || registered.data?.errors.length)
  const retryCatalog = () => {
    void currentCatalog.refetch()
    void registered.refetch()
  }
  const showCatalogError = !availableRows.length && catalogFailed && !tools.searching
  const install = useMutation({
    mutationFn: (r: Row) => api(`/api/resources`, { method: "POST", body: { resource_id: r.id } }),
    onSuccess: (_, r) => { toast(tr("已安装 {0}", [r.title]), { description: tr("连接账号并审核工具后才会开放。") }); openDetail("mcps", r.id) },
    onError: (e) => toast.error(errorText(e)),
    onSettled: () => queries.invalidateQueries({ queryKey: ["mcps"] }),
  })
  const [removing, setRemoving] = React.useState<Row | null>(null)
  const uninstall = useUninstall()
  const [forgetting, setForgetting] = React.useState<Row | null>(null)
  const forget = useMutation({
    mutationFn: (id: string) => api(`/api/resources/custom/${encodeURIComponent(id)}`, { method: "DELETE" }),
    onSuccess: () => toast(tr("已删除注册")),
    onError: (e) => toast.error(errorText(e)),
    onSettled: () => queries.invalidateQueries({ queryKey: ["mcps"] }),
  })

  if (installed.error && !installed.data) return (
    <LoadError title={tr("MCP 加载失败")} error={installed.error} retry={() => void installed.refetch()} />
  )
  return (
    <div className="flex flex-col gap-4">
      <ListToolbar loading={!installed.data || catalogLoading} primary={<CustomizeNav current="mcps" counts={counts.counts} loading={counts.loading} />}>
        <ListIcons>
          <ListSearch value={tools.q} onChange={tools.setQ} label={tr("搜索 MCP")} />
          <ListSort value={tools.sort} onValueChange={tools.setSort} options={byName((r: Row) => r.title)} />
        </ListIcons>
        {write && <Button onClick={() => setCustom(true)}><Plus data-icon="inline-start" />{tr("添加 MCP")}</Button>}
      </ListToolbar>
      {catalogFailed && !showCatalogError && (
        <p className="text-xs text-muted-foreground">{tr("部分 MCP 目录暂时无法加载。")}</p>
      )}
      {!installed.data || (!mine.length && catalogLoading) || searchLoading ? <ListSkeleton />
        : showCatalogError && !installedRows.length ? (
        <PageEmpty icon={<TriangleAlert />} title={tr("MCP 目录加载失败")} description={tr("请重试加载可接入的 MCP。")}>
          <Button variant="secondary" onClick={retryCatalog}><RefreshCw data-icon="inline-start" />{tr("重试")}</Button>
        </PageEmpty>
      ) : !installedRows.length && !availableRows.length && !tools.searching ? (
        <McpListEmpty discover={offered.length > 0} onDiscover={offered.length ? () => scrollToAvailable() : undefined} onAdd={write ? () => setCustom(true) : undefined} />
      ) : !installedRows.length && !availableRows.length ? <NoMatch onClear={() => tools.setQ("")} /> : (
        <div className="flex flex-col gap-6">
          {installedRows.length > 0 && <ListSection title={tr("已接入")} count={installedRows.length} action={installedRows.length > 8 && !tools.searching
            ? <Button variant="ghost" size="sm" onClick={() => setExpanded((v) => ({ ...v, installed: !v.installed }))}>{expanded.installed ? tr("收起") : tr("显示全部 {0} 个", [installedRows.length])}</Button> : undefined}>
            {installedRows.slice(0, tools.searching || expanded.installed ? installedRows.length : 8).map((r) => {
              const s = mcpState(r.status, r.connected)
              const issue = r.status === "failed" || r.status === "invalid" || !r.connected
              const source = SOURCE_LABEL[r.source] ?? r.source
              const host = r.homepage ? r.homepage.replace(/^https?:\/\//, "").replace(/\/.*$/, "") : ""
              const meta = issue ? r.detail || s.label : r.source === "custom" && host ? `${source} · ${host}` : source
              return <ItemRow key={r.id} media={<Logo src={r.logo} title={r.title} />} title={r.title} meta={meta} metaTone={issue ? "danger" : undefined}
                status={<StatusBadge tone={s.tone}>{s.label}</StatusBadge>} onOpen={() => openDetail("mcps", r.id)}
                menu={<RowMenu items={[
                  { label: tr("查看详情"), icon: Eye, onSelect: () => openDetail("mcps", r.id) },
                  ...(write ? ["separator" as const, { label: tr("卸载"), icon: Trash2, destructive: true, onSelect: () => setRemoving(r) }] : []),
                ]} />} />
            })}
          </ListSection>}
          {availableRows.length > 0 && <ListSection id="available" title={tr("可接入")} count={availableRows.length} action={availableRows.length > 8 && !tools.searching
            ? <Button variant="ghost" size="sm" onClick={() => setExpanded((v) => ({ ...v, available: !v.available }))}>{expanded.available ? tr("收起") : tr("显示全部 {0} 个", [availableRows.length])}</Button> : undefined}>
            <ItemGrid>{availableRows.slice(0, tools.searching || expanded.available ? availableRows.length : 8).map((r) => (
              <ItemCard key={r.id} media={<Logo src={r.logo} title={r.title} />} title={r.title} desc={r.summary}
                meta={SOURCE_LABEL[r.source] ?? r.source} onOpen={() => openDetail("mcps", r.id)}
                action={write ? { label: tr("安装 {0}", [r.title]), pending: install.isPending, onClick: () => install.mutate(r) } : undefined}
                menu={write && r.source === "custom" ? <RowMenu items={[
                  { label: tr("查看详情"), icon: Eye, onSelect: () => openDetail("mcps", r.id) },
                  "separator" as const,
                  { label: tr("删除注册"), icon: Trash2, destructive: true, onSelect: () => setForgetting(r) },
                ]} /> : undefined} />
            ))}</ItemGrid>
          </ListSection>}
        </div>
      )}
      <UninstallDialog title={removing?.title} open={!!removing} onOpenChange={(o) => !o && setRemoving(null)} onConfirm={() => { uninstall.mutate(removing!.id); setRemoving(null) }} />
      <AlertDialog open={!!forgetting} onOpenChange={(o) => !o && setForgetting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tr("删除 {0} 的注册？", [forgetting?.title])}</AlertDialogTitle>
            <AlertDialogDescription>{tr("它会从列表里消失；以后要用，需要重新添加自定义 MCP。")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tr("取消")}</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => { forget.mutate(forgetting!.id); setForgetting(null) }}>{tr("删除注册")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <CustomMcpDialog open={custom} onOpenChange={setCustom} />
    </div>
  )
}

function useUninstall() {
  const queries = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api<{ removed?: boolean; held_by?: unknown }>(path(id), { method: "DELETE" }),
    onSuccess: () => toast(tr("已卸载")),
    onError: (e) => toast.error(errorText(e)),
    onSettled: () => queries.invalidateQueries({ queryKey: ["mcps"] }),
  })
}

function UninstallDialog({ title, open, onOpenChange, onConfirm }: { title?: string; open: boolean; onOpenChange: (o: boolean) => void; onConfirm: () => void }) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{tr("卸载 {0}？", [title])}</AlertDialogTitle>
          <AlertDialogDescription>{tr("它的工具会立刻对 Agent 关闭，已授权的账号连接也会撤销。")}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{tr("取消")}</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={onConfirm}>{tr("卸载")}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

// 添加自定义 MCP: registered and installed in one act (POST /api/resources/custom).
const IDENT = /^[a-z0-9-]{1,24}$/
function CustomMcpDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const queries = useQueryClient()
  const [id, setId] = React.useState("")
  const [manualName, setManualName] = React.useState(false)
  const [desc, setDesc] = React.useState("")
  const [url, setUrl] = React.useState("")
  const [auth, setAuth] = React.useState("auto")
  const i = (manualName ? id : mcpNameFromUrl(url)).trim(), u = url.trim()
  const idBad = !!i && !IDENT.test(i)
  const urlBad = !!u && !/^https:\/\/[^\s/]+\.[^\s]+$/.test(u)
  const ready = !!i && !idBad && !!u && !urlBad
  // Closing with something written asks first, as leaving an automation's editor does.
  const guard = useNavigationGuard()
  const reset = (v: boolean) => { if (!v) { guard.clearDirty(); setId(""); setManualName(false); setDesc(""); setUrl(""); setAuth("auto") } onOpenChange(v) }
  const close = (toAvailable = false) => {
    guard.setDirty(!!(i || u || desc.trim() || auth !== "auto"))
    guard.request(() => { reset(false); if (toAvailable) scrollToAvailable() })
  }
  const register = useMutation({
    mutationFn: () => api<{ resource_id: string }>("/api/resources/custom", { method: "POST", body: { name: i, url: u, summary: desc.trim(), auth } }),
    onSuccess: (r) => { reset(false); toast(tr("已注册并安装 {0}", [i]), { description: tr("连接账号并审核工具后才会开放。") }); navigate(`mcps/${r.resource_id}`) },
    onError: (e) => toast.error(errorText(e)),
    onSettled: () => queries.invalidateQueries({ queryKey: ["mcps"] }),
  })
  return (
    <Dialog open={open} onOpenChange={(v) => v ? reset(v) : close()}>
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
              {idBad ? <FieldError id="m-id-error" className="text-xs">{tr("只能用小写字母、数字和 -。")}</FieldError> : <FieldDescription>{tr("按地址自动填好，可以改。显示在 MCP 列表里，也是每个工具名的前缀；小写字母、数字和 -。")}</FieldDescription>}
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
          <Button disabled={!ready || register.isPending} onClick={() => register.mutate()}>{tr("注册并安装")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function LiveMcp({ id }: { id: string }) {
  const { can } = useSession()
  const write = can("resources:write")
  const policy = can("resources:policy")
  const queries = useQueryClient()
  const detail = useQuery({ queryKey: ["mcps", "one", id], queryFn: () => api<McpDetail>(path(id)) })
  const refresh = () => queries.invalidateQueries({ queryKey: ["mcps"] })
  const act = useMutation({
    mutationFn: ({ verb, method = "POST", body }: { verb: string; method?: "POST" | "DELETE"; body?: unknown; done?: string }) => api<{ status?: string; detail?: string }>(verb ? `${path(id)}/${verb}` : "/api/resources", { method, body }),
    onSuccess: (r, { done }) => { if (r?.status === "failed" || r?.status === "invalid") toast.error(r.detail || tr("连接失败")); else if (done) toast(done, { description: r?.detail || undefined }) },
    onError: (e) => toast.error(errorText(e)),
    onSettled: refresh,
  })
  const uninstall = useUninstall()
  const [removing, setRemoving] = React.useState(false)
  // A connect is a session: the POST answers once the authorization link exists, then this
  // polls GET .../connect until the vendor (and you) are done.
  const [session, setSession] = React.useState<McpSession | null>(null)
  const alive = React.useRef(true)
  React.useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const connecting = session?.state === "starting" || session?.state === "pending"
  // Switching account: a server that takes a typed key shows its form again (the new key goes
  // with force); one that uses a vendor consent goes straight to it.
  const [switching, setSwitching] = React.useState(false)
  const typed = (detail.data?.auth?.fields ?? []).some((f) => f.stage === "account")
  const connect = async (body: { fields?: Record<string, string>; force?: boolean }) => {
    setSession({ state: "starting", url: null, detail: null })
    try {
      let s = await api<McpSession>(`${path(id)}/connect`, { method: "POST", body: { fields: body.fields ?? {}, ...(body.force ? { force: true } : {}) } })
      // Up to ten minutes for the person to finish at the vendor, as core's page allows.
      for (let i = 0; alive.current && i < 300 && (s.state === "starting" || s.state === "pending"); i += 1) {
        setSession(s)
        await new Promise((done) => setTimeout(done, 2000))
        s = await api<McpSession>(`${path(id)}/connect`)
      }
      if (!alive.current) return
      if (s.state === "connected") { setSession(null); toast(tr("已连接")) } else setSession(s)
      void refresh()
    } catch (e) {
      if (!alive.current) return
      setSession({ state: "error", url: null, detail: errorText(e) })
      // The plan grew a field the page never showed: read the installation again.
      if (e instanceof ApiError && e.status === 422) void refresh()
    }
  }

  const m = detail.data
  if (detail.error && !m) return (
    <LoadError title={detail.error instanceof ApiError && detail.error.status === 404 ? tr("没有这个 MCP") : tr("MCP 加载失败")} error={detail.error} />
  )
  if (!m) return <DetailSkeleton />
  const s = mcpState(m.status, m.connected)
  const enabled = m.status !== "disabled"
  return (
    <div className="flex flex-col gap-8">
      <DetailHead
        media={<LogoImg src={m.logo} size="lg" fallback={m.title.trim().slice(0, 1).toUpperCase() || <Server />} />}
        title={m.title}
        meta={<><StatusBadge tone={s.tone}>{s.label}</StatusBadge>{m.installed && <span>{tr("{0} 个工具", [m.tools.length])}</span>}</>}
        toggle={m.installed && write ? { checked: enabled, onCheckedChange: (on) => act.mutate({ verb: on ? "enable" : "disable", done: on ? tr("已启用 {0}", [m.title]) : tr("已停用 {0}", [m.title]) }), label: enabled ? tr("停用 {0}", [m.title]) : tr("启用 {0}", [m.title]) } : undefined}
        actions={!write ? undefined : m.installed ? <HeadMore>
          {m.connected && m.needs_credential && <DropdownMenuItem onSelect={() => typed ? setSwitching(true) : void connect({ force: true })}><RefreshCw />{tr("换一个账号连接")}</DropdownMenuItem>}
          <DropdownMenuItem onSelect={() => act.mutate({ verb: "test", done: tr("{0} 连接正常", [m.title]) })}><PlugZap />{tr("测试连接")}</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => setRemoving(true)}><Trash2 />{tr("卸载")}</DropdownMenuItem>
        </HeadMore> : <Button disabled={act.isPending} onClick={() => act.mutate({ verb: "", body: { resource_id: id }, done: tr("已安装 {0}", [m.title]) })}><Plus data-icon="inline-start" />{tr("安装")}</Button>}
      />
      <DetailGrid aside={
        <SidePanel>
          {m.summary && <Prop label={tr("简介")}><span>{m.summary}</span></Prop>}
          <Prop label={tr("来源")}><span>{SOURCE_LABEL[m.source] ?? m.source}</span></Prop>
          {m.homepage && <Prop label={tr("主页")}><a href={m.homepage} target="_blank" rel="noopener" className="w-fit text-info underline-offset-4 hover:underline [overflow-wrap:anywhere]">{m.homepage.replace(/^https?:\/\//, "")}<ExternalLink className="ml-1 inline size-3.5 text-muted-foreground" /></a></Prop>}
          {m.detail && m.status !== "failed" && m.status !== "invalid" && <Prop label={tr("状态说明")}><span className="text-xs text-muted-foreground">{m.detail}</span></Prop>}
        </SidePanel>
      }>
        {!m.installed ? (
          <Block title={tr("安装后")}>
            <CardContent className="flex flex-col items-start gap-3 border-t px-5 py-4"><p className="text-sm leading-6 text-muted-foreground">{tr("安装只是记录选择：连接账号、逐个审核工具之前，Stevin 用不到它的任何工具。")}</p>
            {write && <><Button disabled={act.isPending} onClick={() => act.mutate({ verb: "", body: { resource_id: id }, done: tr("已安装 {0}", [m.title]) })}><Plus data-icon="inline-start" />{tr("安装")} {m.title}</Button></>}</CardContent>
          </Block>
        ) : <>
          {(m.status === "failed" || m.status === "invalid") && m.detail && <Alert variant="destructive"><TriangleAlert /><AlertTitle>{mcpNote(m.detail)?.title ?? tr("连接失败")}</AlertTitle><AlertDescription>{mcpNote(m.detail)?.text ?? m.detail}</AlertDescription></Alert>}
          <ConnectSessionNote session={session} />
          {write && (!m.connected || m.status === "pending_auth" || switching) && <ConnectForm m={m} busy={connecting} onConnect={(fields) => { void connect({ fields, force: switching }); setSwitching(false) }} />}
          <ToolReview m={m} editable={policy} onSaved={refresh} />
        </>}
      </DetailGrid>
      <UninstallDialog title={m.title} open={removing} onOpenChange={setRemoving} onConfirm={() => { uninstall.mutate(id, { onSuccess: () => navigate("mcps") }); setRemoving(false) }} />
    </div>
  )
}

function ConnectSessionNote({ session }: { session: McpSession | null }) {
  if (!session) return null
  if (session.state === "error") return <Alert variant="destructive"><TriangleAlert /><AlertTitle>{tr("连接失败")}</AlertTitle>{session.detail && <AlertDescription>{session.detail}</AlertDescription>}</Alert>
  return (
    <Alert>
      <Info />
      <AlertTitle>{session.url ? tr("等待你在对方页面授权") : tr("正在获取授权链接…")}</AlertTitle>
      <AlertDescription>{session.url ? tr("在新标签页里完成授权，这里会自动更新。") : session.detail || tr("稍等片刻。")}</AlertDescription>
      {session.url && <Button size="sm" className="col-start-2 mt-2 w-fit" asChild><a href={session.url} target="_blank" rel="noopener"><ExternalLink data-icon="inline-start" />{tr("打开授权页面")}</a></Button>}
    </Alert>
  )
}

// The fields come from the installation's auth plan: an account's key or token, or the app
// identity this deployment is registered as at the vendor. None at all for a consent screen.
// Write-only: posted once and never shown back.
function ConnectForm({ m, busy, onConnect }: { m: McpDetail; busy: boolean; onConnect: (fields: Record<string, string>) => void }) {
  const fields = (m.auth?.fields ?? []).filter((f) => f.stage !== "header")
  const [values, setValues] = React.useState<Record<string, string>>({})
  const [missing, setMissing] = React.useState(false)
  const stages = [["account", null], ["config", tr("应用身份（本部署在对方那里注册的应用，所有人共用，选填）")]] as const
  return (
    <Block title={tr("连接账号")} hint={fields.length ? tr("填好后连接；密钥只存在服务器上，不会回传到浏览器。") : tr("会打开对方的授权页面，授权后回到这里。")}>
      <CardContent className="border-t px-5 py-4">
        <form noValidate className="flex max-w-md flex-col gap-4" onSubmit={(e) => { e.preventDefault(); if (fields.some((f) => f.required && !(values[f.name] ?? "").trim())) { setMissing(true); return } onConnect(Object.fromEntries(Object.entries(values).filter(([, v]) => v.trim()))) }}>
          {m.dcr === "failed" && <p className="text-sm text-destructive">{tr("上次没能读到对方的授权信息，不确定是否需要应用身份。点连接会再试一次。")}</p>}
          {stages.map(([stage, title]) => {
            const group = fields.filter((f) => f.stage === stage)
            if (!group.length) return null
            return <FieldGroup key={stage}>
              {title && <p className="text-xs text-muted-foreground">{title}</p>}
              {group.map((f) => <Field key={f.name}>
                <FieldLabel htmlFor={`auth-${f.name}`}>{f.name === "token" ? tr("令牌") : f.label}{!f.required && <span className="font-normal text-muted-foreground">{tr("（选填）")}</span>}</FieldLabel>
                <Input id={`auth-${f.name}`} type={f.secret ? "password" : "text"} autoComplete="off" aria-invalid={(missing && f.required && !(values[f.name] ?? "").trim()) || undefined} placeholder={f.description} value={values[f.name] ?? ""} onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))} />
                {missing && f.required && !(values[f.name] ?? "").trim() && <FieldError>{tr("这一项必填")}</FieldError>}
              </Field>)}
            </FieldGroup>
          })}
          {m.auth?.guide_url && <a className="w-fit text-sm text-info underline-offset-4 hover:underline" href={m.auth.guide_url} target="_blank" rel="noopener">{tr("去哪里拿这些？")}<ExternalLink className="ml-1 inline size-3.5" /></a>}
          <Button type="submit" className="w-fit" disabled={busy}><Plug data-icon="inline-start" />{busy ? tr("连接中…") : tr("连接")}</Button>
        </form>
      </CardContent>
    </Block>
  )
}

// The review approves an EXACT set of tools: every change saves the whole set, optimistic, and
// is put back if core refuses it.
function ToolReview({ m, editable, onSaved }: { m: McpDetail; editable: boolean; onSaved: () => void }) {
  const [filter, setFilter] = React.useState("all")
  const [allowed, setAllowed] = React.useState(() => new Set(m.tools.filter((t) => t.reviewed).map((t) => t.name)))
  const [seen, setSeen] = React.useState(m)
  if (seen !== m) { setSeen(m); setAllowed(new Set(m.tools.filter((t) => t.reviewed).map((t) => t.name))) }
  const save = useMutation({
    mutationFn: (next: Set<string>) => api<{ status: string; detail: string }>(`${path(m.resource_id)}/tools`, { method: "PUT", body: { tools: [...next] } }),
    onError: (e, _next, before) => { setAllowed(before as Set<string>); toast.error(errorText(e)) },
    onMutate: () => allowed,
    onSettled: onSaved,
  })
  const apply = (next: Set<string>) => { setAllowed(next); save.mutate(next) }
  if (!m.tools.length) return <InlineEmpty>{m.connected ? tr("这个服务器还没有报告任何工具。测试一下连接再看。") : tr("连接账号后，审核并启用需要的工具。")}</InlineEmpty>
  // tools and tool_groups are separate copies in core's answer: match them by name.
  const shown = new Set(m.tools.filter((t) => filter === "all" || (filter === "on") === allowed.has(t.name)).map((t) => t.name))
  const groups = m.tool_groups.length ? m.tool_groups : [{ access: "data:read", tools: m.tools }]
  const firstGroup = groups.find((g) => g.tools.some((t) => shown.has(t.name)))?.access
  return (
    <div className="flex flex-col gap-3">
      {m.unreviewed && <p className="text-sm text-muted-foreground">{tr("还没审核过：在下面逐个允许 Stevin 使用的工具。")}</p>}
      <Tabs value={filter} onValueChange={setFilter}>
        <TabsList>
          <TabsTrigger value="all" aria-controls={undefined} className="gap-1.5 px-3">{tr("全部")}<span className="text-muted-foreground tabular-nums">{m.tools.length}</span></TabsTrigger>
          <TabsTrigger value="on" aria-controls={undefined} className="gap-1.5 px-3">{tr("已允许")}<span className="text-muted-foreground tabular-nums">{allowed.size}</span></TabsTrigger>
          <TabsTrigger value="off" aria-controls={undefined} className="gap-1.5 px-3">{tr("未允许")}<span className="text-muted-foreground tabular-nums">{m.tools.length - allowed.size}</span></TabsTrigger>
        </TabsList>
      </Tabs>
      <Card className="gap-0 py-0">
        {groups.map((g, gi) => {
          const meta = ACCESS[g.access] ?? { label: g.access, hint: "" }
          const rows = g.tools.filter((t) => shown.has(t.name))
          if (!rows.length) return null
          const n = g.tools.filter((t) => allowed.has(t.name)).length
          const mode = n === g.tools.length ? "allow" : n === 0 ? "deny" : "custom"
          const setMode = (v: string) => apply(v === "allow" ? new Set([...allowed, ...g.tools.map((t) => t.name)]) : new Set([...allowed].filter((x) => !g.tools.some((t) => t.name === x))))
          return (
            <Collapsible key={g.access} defaultOpen={g.access === firstGroup} className={cn(gi > 0 && "border-t")}>
              <div className="flex h-12 items-center gap-3 bg-muted/30 px-5">
                <CollapsibleTrigger className="group/tg flex min-w-0 flex-1 items-center gap-2 text-left">
                  <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-data-[state=closed]/tg:-rotate-90" />
                  <span className="font-medium">{meta.label}</span>
                  <Badge variant="outline" className="rounded-full font-normal tabular-nums">{n}/{g.tools.length}</Badge>
                </CollapsibleTrigger>
                {editable && g.access !== "data:delete" && (
                  <MenuSelect size="sm" align="end" value={mode} onValueChange={setMode} label={tr("{0}工具", [meta.label])} className="w-28" disabled={save.isPending}
                    options={[{ value: "allow", label: tr("全部允许") }, { value: "deny", label: tr("全部拒绝") }, { value: "custom", label: tr("自定义"), disabled: true }]} />
                )}
              </div>
              <CollapsibleContent>
                {meta.hint && <p className="border-t py-2.5 pr-5 pl-11 text-xs text-muted-foreground">{meta.hint}</p>}
                {rows.map((t) => (
                  <div key={t.name} className="flex items-center gap-4 border-t py-3 pr-5 pl-11">
                    <div className="min-w-0 flex-1" title={t.name}>
                      <div className="truncate">{t.label}</div>
                      {t.description && <div className="truncate text-xs text-muted-foreground">{t.description}</div>}
                    </div>
                    {t.confirm && <Badge variant="secondary" className="font-normal">{tr("需确认")}</Badge>}
                    <Switch checked={allowed.has(t.name)} disabled={!editable || save.isPending} aria-label={tr("允许 Stevin 使用 {0}", [t.label])}
                      onCheckedChange={(v) => { const next = new Set(allowed); if (v) next.add(t.name); else next.delete(t.name); apply(next) }} />
                  </div>
                ))}
              </CollapsibleContent>
            </Collapsible>
          )
        })}
      </Card>
      {!editable && <p className="text-xs text-muted-foreground">{tr("审核工具需要「资源策略」权限。")}</p>}
    </div>
  )
}
