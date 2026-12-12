// The MCP page on core's data. The list is what is installed (GET /api/resources, names and
// summaries from the directory) and what can be (GET /api/resources/catalog); a server's own
// page reads GET /api/resources/{id} and drives install, connect (OAuth link or typed key),
// test, the tool review (an EXACT approved set, PUT .../tools), enable/disable and uninstall.
import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { ArrowRight, ArrowUpRight, ChevronDown, Eye, Info, Plug, PlugZap, Power, RefreshCw, Server, Trash2 } from "lucide-react"
import { toast } from "@/lib/toast"

import { CustomizeAdd } from "@/components/customize-add"
import { scrollToAvailable } from "@/components/customize"
import { CONNECTION_ROW, ConnectionInfo, DetailGrid, DetailHead, DetailTabs, Facts, FactTag, HeadMore, InfoPanel, MeasuredClamp, openDetail, Panel, PanelRow, Prop, Section, TabPane, useListed } from "@/components/detail"
import { McpListEmpty } from "@/components/mcp-list-empty"
import { MenuSelect } from "@/components/menu-select"
import { byName, IconTip, InlineEmpty, ItemCard, ItemGrid, ItemRow, stated, ListIcons, ListSearch, ListSection, ListSort, ListToolbar, LogoImg, LogoTile, NoMatch, PageEmpty, RowMenu, useListTools } from "@/components/page-table"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { lang, tr } from "@/i18n"
import { api, ApiError, errorText } from "@/lib/api"
import { createToolReviewQueue, type ToolReviewQueue } from "@/lib/tool-review-queue"
import { mcpsCatalogQuery, mcpsInstalledQuery } from "@/lib/customize-queries"
import { ACCESS, managedMcpLabel, managedMcpPlugin, managedMcpUrlConflict, managedToolSelection, mcpNameFromUrl, mcpNote, mcpState, normalizeMcpName, SOURCE_LABEL, VALID_MCP_NAME, type CatalogEntry, type CatalogPage, type McpDetail, type McpSession } from "@/lib/mcps"
import { navigate, urlOf } from "@/lib/router"
import { useNavigationGuard } from "@/components/draft-guard"
import { cn, ICON_LINK, TEXT_LINK, WRAP_LINK } from "@/lib/utils"
import { useSession, warm } from "@/session"
import { LoadError, SectionedListSkeleton } from "@/components/page-table"
import { DetailSkeleton } from "@/components/detail"

const path = (id: string) => `/api/resources/${encodeURIComponent(id)}`
const mcpQuery = (id: string) => ({ queryKey: ["mcps", "one", id], queryFn: () => api<McpDetail>(path(id)) })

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
  const known = new Map([...(catalog.data?.entries ?? []), ...(registered.data?.entries ?? [])].map((e) => [e.resource_id, e]))
  type Row = { id: string; title: string; summary: string; source: string; managedBy?: string; logo?: string; homepage?: string; detail?: string; status: CatalogEntry["status"]; connected: boolean; installed: boolean }
  const mine: Row[] = (installed.data?.resources ?? []).map((r) => ({ id: r.resource_id, title: r.title, summary: known.get(r.resource_id)?.summary ?? "", source: r.source, managedBy: r.managed_by, logo: known.get(r.resource_id)?.logo, homepage: known.get(r.resource_id)?.homepage, detail: r.detail, status: r.status, connected: r.connected, installed: true }))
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
    onSuccess: (_, r) => { toast.success(tr("已安装 {0}", [r.title]), { description: tr("连接账号并审核工具后才会开放。") }); openDetail("mcps", r.id) },
    onError: (e) => toast.error(errorText(e)),
    onSettled: () => queries.invalidateQueries({ queryKey: ["mcps"] }),
  })
  const [removing, setRemoving] = React.useState<Row | null>(null)
  const uninstall = useUninstall()
  const [forgetting, setForgetting] = React.useState<Row | null>(null)
  const forget = useMutation({
    mutationFn: (id: string) => api(`/api/resources/custom/${encodeURIComponent(id)}`, { method: "DELETE" }),
    onSuccess: () => toast.success(tr("已删除注册")),
    onError: (e) => toast.error(errorText(e)),
    onSettled: () => queries.invalidateQueries({ queryKey: ["mcps"] }),
  })

  if (installed.error && !installed.data) return (
    <LoadError title={tr("MCP 加载失败")} error={installed.error} retry={() => void installed.refetch()} />
  )
  return (
    <div className="flex flex-col gap-4">
      <ListToolbar>
        {(!installed.data || catalogLoading || installedRows.length > 0 || availableRows.length > 0 || tools.searching) && (
          <ListIcons>
            <ListSearch value={tools.q} onChange={tools.setQ} label={tr("搜索 MCP")} />
            <ListSort value={tools.sort} onValueChange={tools.setSort} options={byName((r: Row) => r.title)} />
          </ListIcons>
        )}
        <CustomizeAdd canAddMcp={write} canAddSkill={can("skills:write")} onAddMcp={() => setCustom(true)} />
      </ListToolbar>
      {catalogFailed && !showCatalogError && (
        <p className="text-xs text-muted-foreground">{tr("部分 MCP 目录暂时无法加载。")}</p>
      )}
      {!installed.data || (!mine.length && catalogLoading) || searchLoading ? <SectionedListSkeleton rows={3} />
        : showCatalogError && !installedRows.length ? (
        <PageEmpty title={tr("MCP 目录加载失败")} description={tr("请重试加载可接入的 MCP。")}>
          <Button variant="secondary" onClick={retryCatalog}><RefreshCw data-icon="inline-start" />{tr("重试")}</Button>
        </PageEmpty>
      ) : !installedRows.length && !availableRows.length && !tools.searching ? (
        <McpListEmpty discover={offered.length > 0} onDiscover={offered.length ? () => scrollToAvailable() : undefined} onAdd={write ? () => setCustom(true) : undefined} />
      ) : !installedRows.length && !availableRows.length ? <NoMatch>{tr("没有与「{0}」匹配的 MCP", [tools.q.trim()])}</NoMatch> : (
        <div className="flex flex-col gap-6">
          {installedRows.length > 0 && <ListSection title={tr("已接入")} count={installedRows.length} action={installedRows.length > 8 && !tools.searching
            ? <Button variant="ghost" size="sm" onClick={() => setExpanded((v) => ({ ...v, installed: !v.installed }))}>{expanded.installed ? tr("收起") : tr("显示全部 {0} 个", [installedRows.length])}</Button> : undefined}>
            {installedRows.slice(0, tools.searching || expanded.installed ? installedRows.length : 8).map((r) => {
              const s = mcpState(r.status, r.connected)
              const issue = (s.tone === "bad" || s.tone === "warn") && (r.detail || s.label)
              const source = SOURCE_LABEL[r.source] ?? r.source
              const host = r.homepage ? r.homepage.replace(/^https?:\/\//, "").replace(/\/.*$/, "") : ""
              const meta = r.managedBy ? managedMcpLabel(r.managedBy) : r.source === "custom" && host ? `${source} · ${host}` : source
              return <ItemRow key={r.id} media={<Logo src={r.logo} title={r.title} />} title={r.title} {...stated(s, meta, issue)}
                onOpen={() => openDetail("mcps", r.id)} onIntent={() => warm(mcpQuery(r.id))}
                menu={<RowMenu items={[
                  { label: tr("查看详情"), icon: Eye, onSelect: () => openDetail("mcps", r.id) },
                  ...(write && !r.managedBy ? ["separator" as const, { label: tr("移除"), icon: Trash2, destructive: true, onSelect: () => setRemoving(r) }] : []),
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
      <LiveCustomMcpDialog open={custom} onOpenChange={setCustom} />
    </div>
  )
}

function useUninstall() {
  const queries = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api<{ removed?: boolean; held_by?: unknown }>(path(id), { method: "DELETE" }),
    onSuccess: () => toast.success(tr("已移除")),
    onError: (e) => toast.error(errorText(e)),
    onSettled: () => queries.invalidateQueries({ queryKey: ["mcps"] }),
  })
}

function UninstallDialog({ title, open, onOpenChange, onConfirm }: { title?: string; open: boolean; onOpenChange: (o: boolean) => void; onConfirm: () => void }) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{tr("移除 {0}？", [title])}</AlertDialogTitle>
          <AlertDialogDescription>{tr("移除后，Stevin 将立即停止调用其工具，并撤销已授权的账号连接。")}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{tr("取消")}</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={onConfirm}>{tr("移除")}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

// 添加自定义 MCP: registered and installed in one act (POST /api/resources/custom).
export function LiveCustomMcpDialog({ open, onOpenChange, navigateOnSuccess = true, onBrowseAvailable }: { open: boolean; onOpenChange: (v: boolean) => void; navigateOnSuccess?: boolean; onBrowseAvailable?: () => void }) {
  const queries = useQueryClient()
  const [id, setId] = React.useState("")
  const [manualName, setManualName] = React.useState(false)
  const [desc, setDesc] = React.useState("")
  const [url, setUrl] = React.useState("")
  const [auth, setAuth] = React.useState("auto")
  const nameInput = manualName ? id : mcpNameFromUrl(url)
  const i = normalizeMcpName(nameInput), u = url.trim()
  const idBad = !!i && !VALID_MCP_NAME.test(i)
  const urlBad = !!u && !/^https:\/\//i.test(u)
  const ready = !!i && !idBad && !!u && !urlBad
  const [managedConflict, setManagedConflict] = React.useState<ReturnType<typeof managedMcpUrlConflict>>(null)
  // Closing with something written asks first, as leaving an automation's editor does.
  const guard = useNavigationGuard()
  const reset = (v: boolean) => { if (!v) { guard.clearDirty(); setId(""); setManualName(false); setDesc(""); setUrl(""); setAuth("auto"); setManagedConflict(null) } onOpenChange(v) }
  const close = (afterClose?: () => void) => {
    guard.setDirty(!!(i || u || desc.trim() || auth !== "auto"))
    guard.request(() => { reset(false); afterClose?.() })
  }
  const register = useMutation({
    mutationFn: (allowManagedUrl: boolean) => api<{ resource_id: string }>("/api/resources/custom", {
      method: "POST",
      body: { name: i, url: u, summary: desc.trim(), auth, ...(allowManagedUrl && { allow_managed_url: true }) },
    }),
    onSuccess: (r) => { reset(false); toast.success(tr("已注册并安装 {0}", [i]), { description: tr("连接账号并审核工具后才会开放。") }); if (navigateOnSuccess) navigate(`mcps/${r.resource_id}`) },
    onError: (e) => {
      const conflict = e instanceof ApiError ? managedMcpUrlConflict(e.status, e.detail) : null
      if (conflict) setManagedConflict(conflict)
      else toast.error(errorText(e))
    },
    onSettled: () => queries.invalidateQueries({ queryKey: ["mcps"] }),
  })
  return (
    <Dialog open={open} onOpenChange={(v) => v ? reset(v) : close()}>
      <DialogContent className="gap-5 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{tr("添加自定义 MCP")}</DialogTitle>
            <DialogDescription>
              {tr("按地址接入一个远程 MCP 服务器。常用的服务可以直接在")}
            <button type="button" className={cn(ICON_LINK, "mx-1 rounded-sm align-bottom outline-none focus-visible:outline-1 focus-visible:outline-info-border")} onClick={() => close(onBrowseAvailable ?? scrollToAvailable)}>{tr("可接入")}<ArrowRight /></button>
            {tr("里安装。")}
          </DialogDescription>
        </DialogHeader>
        <FieldGroup className="gap-5 [&_[data-slot=field-description]]:text-xs">
          <Field data-invalid={urlBad || !!managedConflict || undefined}>
            <FieldLabel htmlFor="m-url">{tr("服务器地址")}</FieldLabel>
            <Input id="m-url" autoFocus type="url" value={url} onChange={(e) => { setUrl(e.target.value); setManagedConflict(null) }} disabled={register.isPending} placeholder="https://mcp.example.com/mcp" spellCheck={false} aria-invalid={urlBad || !!managedConflict || undefined} aria-describedby={urlBad || managedConflict ? "m-url-error" : undefined} className="font-mono" />
            {urlBad ? <FieldError id="m-url-error" className="text-xs">{tr("要以 https:// 开头的完整地址。")}</FieldError> : managedConflict
              ? <FieldError id="m-url-error" className="text-xs">
                {managedConflict.message}{" "}
                <a className="underline" href={urlOf(managedConflict.route)} onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
                  e.preventDefault()
                  close(() => navigate(managedConflict.route))
                }}>{tr("前往插件管理")}</a>
                <span className="mt-1 block">{tr("如需使用不同的凭据，可以继续添加独立连接。")}</span>
              </FieldError>
              : <FieldDescription>{tr("HTTPS 地址，例如 https://mcp.example.com/mcp。")}</FieldDescription>}
          </Field>
          <Field data-invalid={idBad || undefined}>
            <FieldLabel htmlFor="m-id">{tr("名称")}</FieldLabel>
            <Input id="m-id" value={nameInput} onChange={(e) => { const value = e.target.value; setId(value); setManualName(!!value) }} placeholder="linear" spellCheck={false} aria-invalid={idBad || undefined} aria-describedby={idBad ? "m-id-error" : undefined} className="font-mono" />
            <div className="flex items-baseline justify-between gap-3">
              {idBad ? <FieldError id="m-id-error" className="text-xs">{tr("名称需为 1–24 个字母、数字或连字符，并以字母或数字开头。")}</FieldError> : <FieldDescription>{tr("按地址自动填好，可以改。显示在 MCP 列表里，也是每个工具名的前缀；小写字母、数字和 -。")}</FieldDescription>}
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
        <Alert><Info /><AlertDescription>{tr("请仅接入受信任的第三方服务器。Stevin 无法控制其提供的工具范围，也无法保证这些工具不会变更。")}</AlertDescription></Alert>
        <DialogFooter>
          <Button variant="secondary" onClick={() => close()}>{tr("取消")}</Button>
          <Button disabled={!ready || register.isPending} onClick={() => register.mutate(!!managedConflict)}>
            {managedConflict ? tr("单独添加") : tr("注册并安装")}
          </Button>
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
  const detail = useQuery(mcpQuery(id))
  const refresh = () => queries.invalidateQueries({ queryKey: ["mcps"] })
  const act = useMutation({
    mutationFn: ({ verb, method = "POST", body }: { verb: string; method?: "POST" | "DELETE"; body?: unknown; done?: string }) => api<{ status?: string; detail?: string }>(verb ? `${path(id)}/${verb}` : "/api/resources", { method, body }),
    onSuccess: (r, { done, verb }) => {
      if (r?.status === "failed" || r?.status === "invalid") toast.error(r.detail || tr("连接失败"))
      else if (done && verb === "test") toast(done, { description: r?.detail || undefined })
      else if (done) toast.success(done, { description: r?.detail || undefined })
    },
    onError: (e) => toast.error(errorText(e)),
    onSettled: refresh,
  })
  const uninstall = useUninstall()
  const [removing, setRemoving] = React.useState(false)
  const [tab, setTab] = React.useState<"overview" | "permissions">("overview")
  const [expandedToolGroups, setExpandedToolGroups] = React.useState<Record<string, boolean>>({})
  // A connect is a session: the POST answers once the authorization link exists, then this
  // polls GET .../connect until the vendor (and you) are done.
  const [session, setSession] = React.useState<McpSession | null>(null)
  const alive = React.useRef(true)
  React.useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const connecting = session?.state === "starting" || session?.state === "pending"
  // Switching account: a server that takes a typed key shows its form again (the new key goes
  // with force); one that uses a vendor consent goes straight to it. Both show in 概况, so
  // choosing it from 权限 goes there.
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
      if (s.state === "connected") { setSession(null); toast.success(tr("已连接")) } else setSession(s)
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
    <LoadError title={detail.error instanceof ApiError && detail.error.status === 404 ? tr("未找到该 MCP") : tr("MCP 加载失败")} error={detail.error} />
  )
  if (!m) return <DetailSkeleton />
  const s = mcpState(m.status, m.connected)
  const plugin = managedMcpPlugin(m.managed_by)
  if (m.managed_by && plugin) return (
    <div className="flex flex-col gap-8">
      <DetailHead
        media={<LogoImg src={m.logo} size="lg" fallback={<Server />} />}
        title={m.title}
        meta={managedMcpLabel(m.managed_by)}
        status={{ tone: s.tone, label: s.label }}
        actions={<Button asChild><a href={urlOf(plugin.route)} onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
          e.preventDefault()
          navigate(plugin.route)
        }}>{plugin.label}<ArrowRight data-icon="inline-end" /></a></Button>}
      />
      {m.detail && <p className="text-sm text-muted-foreground">{m.detail}</p>}
    </div>
  )
  const enabled = m.status !== "disabled"
  const install = () => act.mutate({ verb: "", body: { resource_id: id }, done: tr("已安装 {0}", [m.title]) })
  const headMoreItems = write && m.installed ? <>
    {m.connected && m.needs_credential && <DropdownMenuItem onSelect={() => { setTab("overview"); if (typed) setSwitching(true); else void connect({ force: true }) }}><RefreshCw />{tr("换一个账号连接")}</DropdownMenuItem>}
    <DropdownMenuItem onSelect={() => act.mutate({ verb: "test", done: tr("{0} 连接正常", [m.title]) })}><PlugZap />{tr("测试连接")}</DropdownMenuItem>
    {!enabled && <DropdownMenuItem onSelect={() => act.mutate({ verb: "enable", done: tr("已启用 {0}", [m.title]) })}><Power />{tr("启用")}</DropdownMenuItem>}
    <DropdownMenuSeparator />
    <DropdownMenuItem variant="destructive" onSelect={() => setRemoving(true)}><Trash2 />{tr("移除")}</DropdownMenuItem>
  </> : null
  const connectFormVisible = write && (!m.connected || m.status === "pending_auth" || switching)
  const scrollToConnect = () => {
    const section = document.getElementById("connect")
    section?.scrollIntoView({ behavior: "smooth", block: "center" })
    requestAnimationFrame(() => section?.querySelector<HTMLElement>("input:not(:disabled), button:not(:disabled)")?.focus())
  }
  const groups = m.tool_groups.length ? m.tool_groups : m.tools.length ? [{ access: "data:read", tools: m.tools }] : []
  const listSeparator = lang === "zh" ? "、" : ", "
  const authFields = (m.auth?.fields ?? []).filter((field) => field.stage !== "header")
  const authorization = !m.auth || !m.needs_credential
    ? tr("不需要")
    : authFields.length
      ? tr("填写 {0}", [authFields.map((field) => field.name === "token" ? tr("令牌") : field.label).join(listSeparator)])
      : tr("需要登录授权")
  const moreInfo = (() => {
    const links: React.ReactNode[] = []
    if (m.homepage) {
      const host = (() => { try { return new URL(m.homepage).host } catch { return m.homepage } })()
      const split = Math.max(host.lastIndexOf("."), 0)
      links.push(<a key="homepage" href={m.homepage} target="_blank" rel="noopener" className={WRAP_LINK}><span>{host.slice(0, split)}</span><span className="whitespace-nowrap">{host.slice(split)}<ArrowUpRight /></span></a>)
    }
    if (m.auth?.guide_url) links.push(<a key="guide" href={m.auth.guide_url} target="_blank" rel="noopener" className={WRAP_LINK}><span className="whitespace-nowrap">{tr("接入说明")}<ArrowUpRight /></span></a>)
    return links.length ? <Prop label={tr("更多信息")}>{links}</Prop> : null
  })()
  const connectionStatus = !m.installed ? { tone: "idle" as const, label: tr("未连接") }
    : connecting ? { tone: "running" as const, label: tr("连接中…") }
    : session?.state === "pending" ? { tone: "warn" as const, label: tr("待授权") }
    : session?.state === "error" ? { tone: "bad" as const, label: tr("连接失败") }
    : s
  const cardConnected = m.connected && m.status !== "pending_auth"
  const installPermissionReason = tr("只有有 MCP 管理权限的人才能添加。")
  const connectionAction = !m.installed
    ? write
      ? <Button variant="secondary" disabled={act.isPending} onClick={install}>{tr("连接")}</Button>
      : <IconTip label={installPermissionReason}><Button type="button" variant="secondary" aria-label={tr("连接")} aria-disabled="true" data-disabled="">{tr("连接")}</Button></IconTip>
    : cardConnected
      ? headMoreItems && <HeadMore>{headMoreItems}</HeadMore>
      : connectFormVisible
        ? <Button variant="secondary" disabled={connecting} onClick={scrollToConnect}>{tr("连接")}</Button>
        : null
  const connectionRows: React.ReactNode[] = []
  if (m.connected) connectionRows.push(<PanelRow key="account" className={cn(CONNECTION_ROW, "items-start")}>
    <span className="text-muted-foreground">{tr("账号")}</span><span className="min-w-0 break-all">{m.credential}</span>
  </PanelRow>)
  groups.forEach((group, index) => {
    const key = `${group.access}-${index}`
    const expanded = expandedToolGroups[key] ?? false
    connectionRows.push(<PanelRow key={`tools-${key}`} className={cn(CONNECTION_ROW, "items-start")}>
      <span className="text-muted-foreground">{tr("{0}工具", [ACCESS[group.access]?.label ?? group.access])}</span>
      <div className="min-w-0">
        <MeasuredClamp clampClassName="line-clamp-3" expanded={expanded} after={(truncated) => m.installed
          ? truncated && <button type="button" className={cn("mt-1 rounded-sm text-left text-sm outline-none focus-visible:outline-1 focus-visible:outline-info-border", TEXT_LINK)} onClick={() => setTab("permissions")}>{tr("显示全部 {0} 个", [group.tools.length])}</button>
          : expanded ? <button type="button" className={cn("mt-1 rounded-sm text-left text-sm outline-none focus-visible:outline-1 focus-visible:outline-info-border", TEXT_LINK)} onClick={() => setExpandedToolGroups((current) => ({ ...current, [key]: false }))}>{tr("收起")}</button>
          : truncated && <button type="button" className={cn("mt-1 rounded-sm text-left text-sm outline-none focus-visible:outline-1 focus-visible:outline-info-border", TEXT_LINK)} onClick={() => setExpandedToolGroups((current) => ({ ...current, [key]: true }))}>{tr("显示全部 {0} 个", [group.tools.length])}</button>}>
          {group.tools.map((tool) => tool.label).join(listSeparator)}
        </MeasuredClamp>
      </div>
    </PanelRow>)
  })
  connectionRows.push(<PanelRow key="login" className={cn(CONNECTION_ROW, "items-start")}>
    <span className="text-muted-foreground">{tr("登录|连接信息")}</span>
    <span>{tr(m.auth && m.needs_credential ? "需要|登录" : "不需要|登录")}</span>
  </PanelRow>)
  return (
    <div className="flex flex-col gap-8">
      <DetailHead
        media={<LogoImg src={m.logo} size="lg" fallback={m.title.trim().slice(0, 1).toUpperCase() || <Server />} />}
        title={m.title}
        meta={<><span>{SOURCE_LABEL[m.source] ?? m.source}</span>{m.summary && <span>{m.summary}</span>}</>}
        status={m.installed ? { tone: s.tone, label: s.label } : undefined}
        actions={m.installed
          ? write && headMoreItems && <HeadMore>{headMoreItems}</HeadMore>
          : write
            ? <Button disabled={act.isPending} onClick={install}>{tr("添加")}</Button>
            : <IconTip label={installPermissionReason}><Button type="button" aria-label={tr("添加")} aria-disabled="true" data-disabled="">{tr("添加")}</Button></IconTip>}
      />
      <DetailTabs className="-mt-3 -mb-2" value={m.installed ? tab : "overview"} onValueChange={setTab} label="MCP"
        tabs={m.installed ? [{ id: "overview" as const, label: tr("概况") }, { id: "permissions" as const, label: tr("权限") }] : [{ id: "overview" as const, label: tr("概况") }]} />
      {m.installed && <TabPane active={tab === "permissions"}><ToolReview m={m} editable={policy} onSaved={refresh} /></TabPane>}
      <TabPane active={!m.installed || tab === "overview"}>
        <DetailGrid className="gap-x-12 gap-y-8" aside={
          <Facts>
            <Prop label={tr("来源")}><FactTag className="w-fit">{SOURCE_LABEL[m.source] ?? m.source}</FactTag></Prop>
            <Prop label={tr("授权")}>{authorization}</Prop>
            {moreInfo}
          </Facts>
        }>
          {m.summary && <p className="max-w-3xl text-sm leading-6 [overflow-wrap:anywhere]">{m.summary}</p>}
          {m.installed && <>
            {(m.status === "failed" || m.status === "invalid") && m.detail && <InfoPanel section={tr("连接状态")} tone="bad" title={mcpNote(m.detail)?.title ?? tr("连接失败")} body={mcpNote(m.detail)?.text ?? m.detail} />}
            <ConnectSessionNote session={session} />
            {connectFormVisible && <div id="connect"><ConnectForm m={m} busy={connecting} onConnect={(fields) => { void connect({ fields, force: switching }); setSwitching(false) }} /></div>}
            {m.unreviewed && m.tools.length > 0 && <InfoPanel section={tr("待审核")} tone="warn" title={tr("工具还没审核")} body={tr("到「权限」页逐个允许 Stevin 可以使用的工具。")}
              actions={<Button size="sm" variant="outline" onClick={() => setTab("permissions")}>{tr("去审核工具")}</Button>} />}
          </>}
          <ConnectionInfo name={m.title} status={connectionStatus} actions={connectionAction} hasRows={connectionRows.length > 0} hint={!m.installed ? tr("添加只是记录选择：连接账号、逐个审核工具之前，Stevin 用不到它的任何工具。") : undefined}>
            {connectionRows}
          </ConnectionInfo>
        </DetailGrid>
      </TabPane>
      <UninstallDialog title={m.title} open={removing} onOpenChange={setRemoving} onConfirm={() => { uninstall.mutate(id, { onSuccess: () => navigate("mcps") }); setRemoving(false) }} />
    </div>
  )
}

function ConnectSessionNote({ session }: { session: McpSession | null }) {
  if (!session) return null
  if (session.state === "error") return <InfoPanel section={tr("连接状态")} tone="bad" title={tr("连接失败")} body={session.detail} />
  return (
    <InfoPanel section={tr("连接状态")} title={session.url ? tr("等待你在对方页面授权") : tr("正在获取授权链接…")}
      body={session.url ? tr("在新标签页里完成授权，这里会自动更新。") : session.detail || tr("请稍候…")}
      actions={session.url && <a className={ICON_LINK} href={session.url} target="_blank" rel="noopener">{tr("打开授权页面")}<ArrowUpRight data-icon="inline-end" /></a>} />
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
    <Section title={tr("连接账号")} hint={fields.length ? tr("填好后连接；密钥只存在服务器上，不会回传到浏览器。") : tr("会打开对方的授权页面，授权后回到这里。")}>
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
                {missing && f.required && !(values[f.name] ?? "").trim() && <FieldError>{tr("请填写此项")}</FieldError>}
              </Field>)}
            </FieldGroup>
          })}
          {m.auth?.guide_url && <a className={cn("w-fit text-sm", TEXT_LINK)} href={m.auth.guide_url} target="_blank" rel="noopener">{tr("如何获取凭据？")}<ArrowUpRight className="ml-0.5 inline size-3.5" /></a>}
          <Button type="submit" className="w-fit" disabled={busy}><Plug data-icon="inline-start" />{busy ? tr("连接中…") : tr("连接")}</Button>
        </form>
    </Section>
  )
}

// The review approves an EXACT set of tools: toggles apply optimistically without disabling
// sibling switches, serialize/coalesce in-flight saves, and roll back if core refuses.
export function ToolReview({ m, editable, onSaved, managedReviewPath }: { m: McpDetail; editable: boolean; onSaved: () => void; managedReviewPath?: string }) {
  const [filter, setFilter] = React.useState("all")
  const [allowed, setAllowed] = React.useState(() => new Set(m.tools.filter((t) => t.reviewed).map((t) => t.name)))
  const [seen, setSeen] = React.useState(m)
  const latestRef = React.useRef({ m, managedReviewPath, onSaved })
  React.useEffect(() => {
    latestRef.current = { m, managedReviewPath, onSaved }
  }, [m, managedReviewPath, onSaved])

  const queueRef = React.useRef<ToolReviewQueue | null>(null)
  const getQueue = () => {
    if (!queueRef.current) {
      queueRef.current = createToolReviewQueue({
        initialConfirmed: new Set(m.tools.filter((t) => t.reviewed).map((t) => t.name)),
        send: ({ next, acknowledge, dropped }) => {
          const cur = latestRef.current
          return api<{ status: string; detail: string }>(cur.managedReviewPath ?? `${path(cur.m.resource_id)}/tools`, {
            method: "PUT",
            body: { tools: cur.managedReviewPath ? managedToolSelection(cur.m.tools, next, dropped) : [...next], acknowledge },
          })
        },
        onRollback: (confirmed, e) => {
          setAllowed(confirmed)
          toast.error(errorText(e))
        },
        onIdle: () => latestRef.current.onSaved(),
      })
    }
    return queueRef.current
  }

  React.useEffect(() => {
    if (seen === m) return
    const queue = queueRef.current
    if (queue?.isBusy()) return
    const reviewed = new Set(m.tools.filter((t) => t.reviewed).map((t) => t.name))
    setSeen(m)
    setAllowed(reviewed)
    queue?.syncConfirmed(reviewed)
  }, [m, seen])

  const apply = (next: Set<string>, acknowledge?: string[], dropped?: string[]) => {
    setAllowed(next)
    getQueue().enqueue({ next, acknowledge, dropped })
  }
  if (!m.tools.length) return <InlineEmpty>{m.connected ? tr("这个服务器还没有报告任何工具。测试一下连接再看。") : tr("连接账号后，审核并启用需要的工具。")}</InlineEmpty>
  // tools and tool_groups are separate copies in core's answer: match them by name.
  const shown = new Set(m.tools.filter((t) => filter === "all" || (filter === "on") === allowed.has(t.name)).map((t) => t.name))
  const groups = m.tool_groups.length ? m.tool_groups : [{ access: "data:read", tools: m.tools }]
  const firstGroup = groups.find((g) => g.tools.some((t) => shown.has(t.name)))?.access
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <Tabs value={filter} onValueChange={setFilter}>
        <TabsList>
          <TabsTrigger value="all" aria-controls={undefined} className="gap-1.5 px-3">{tr("全部")}<span className="text-muted-foreground tabular-nums">{m.tools.length}</span></TabsTrigger>
          <TabsTrigger value="on" aria-controls={undefined} className="gap-1.5 px-3">{tr("已允许")}<span className="text-muted-foreground tabular-nums">{allowed.size}</span></TabsTrigger>
          <TabsTrigger value="off" aria-controls={undefined} className="gap-1.5 px-3">{tr("未允许")}<span className="text-muted-foreground tabular-nums">{m.tools.length - allowed.size}</span></TabsTrigger>
        </TabsList>
      </Tabs>
      {m.unreviewed && <p className="min-w-0 text-xs text-muted-foreground">{tr("还没审核过：在下面逐个允许 Stevin 使用的工具。")}</p>}
      </div>
      <div className="flex flex-col gap-6">
        {groups.map((g) => {
          const meta = ACCESS[g.access] ?? { label: g.access, hint: "" }
          const rows = g.tools.filter((t) => shown.has(t.name))
          if (!rows.length) return null
          const n = g.tools.filter((t) => allowed.has(t.name)).length
          const pendingReview = managedReviewPath && g.tools.some((t) => t.changed && t.selected && !allowed.has(t.name))
          const mode = pendingReview ? "custom" : n === g.tools.length ? "allow" : n === 0 ? "deny" : "custom"
          const setMode = (v: string) => {
            if (v === "allow") apply(new Set([...allowed, ...g.tools.filter((t) => !(managedReviewPath && t.changed)).map((t) => t.name)]))
            else {
              const group = g.tools.map((t) => t.name)
              apply(new Set([...allowed].filter((x) => !group.includes(x))), undefined, group)
            }
          }
          return (
            <Collapsible key={g.access} defaultOpen={g.access === firstGroup} className="flex min-w-0 flex-col gap-2">
              <div className="flex min-h-10 items-center gap-3">
                <CollapsibleTrigger className="group/tg flex min-w-0 flex-1 items-center gap-2 text-left text-base font-medium">
                  <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-data-[state=closed]/tg:-rotate-90" />
                  <span>{meta.label}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">{n}/{g.tools.length}</span>
                </CollapsibleTrigger>
                {editable && g.access !== "data:delete" && (
                  <MenuSelect size="sm" align="end" value={mode} onValueChange={setMode} label={tr("{0}工具", [meta.label])} className="w-28 bg-background dark:bg-background"
                    options={[{ value: "allow", label: tr("全部允许") }, { value: "deny", label: tr("全部拒绝") }, { value: "custom", label: tr("自定义"), disabled: true }]} />
                )}
              </div>
              {meta.hint && <p className="text-sm text-muted-foreground">{meta.hint}</p>}
              <CollapsibleContent>
                <Panel>
                {rows.map((t) => (
                  <div key={t.name} className="grid min-h-12 min-w-0 grid-cols-[12rem_minmax(0,1fr)_auto] items-center gap-4 border-t py-2.5 first:border-t-0 max-sm:grid-cols-[minmax(0,1fr)_auto] max-sm:gap-x-3 max-sm:gap-y-1">
                    <span className="w-48 shrink-0 truncate max-sm:col-start-1 max-sm:row-start-1 max-sm:w-auto" title={t.name}>{t.label}</span>
                    <span className="min-w-0 truncate text-muted-foreground max-sm:col-start-1 max-sm:row-start-2 max-sm:w-full">{t.description}</span>
                    {managedReviewPath && t.changed && !allowed.has(t.name) && editable
                      ? <div className="flex items-center gap-2 max-sm:col-start-2 max-sm:row-span-2 max-sm:row-start-1">
                          <Button size="sm" variant="outline" onClick={() => apply(new Set([...allowed, t.name]), [t.name])}>{tr("重新审核")}</Button>
                          {t.selected && <Button size="sm" variant="ghost" onClick={() => apply(allowed, undefined, [t.name])}>{tr("移除")}</Button>}
                        </div>
                      : <Switch className="max-sm:col-start-2 max-sm:row-span-2 max-sm:row-start-1" checked={allowed.has(t.name)} disabled={!editable} aria-label={tr("允许 Stevin 使用 {0}", [t.label])}
                      onCheckedChange={(v) => { const next = new Set(allowed); if (v) next.add(t.name); else next.delete(t.name); apply(next) }} />
                    }
                  </div>
                ))}
                </Panel>
              </CollapsibleContent>
            </Collapsible>
          )
        })}
      </div>
      {!editable && <p className="text-xs text-muted-foreground">{tr("审核工具需要「资源策略」权限。")}</p>}
    </div>
  )
}
