// The MCP page on core's data. The list is what is installed (GET /api/resources, names and
// summaries from the directory) and what can be (GET /api/resources/catalog); a server's own
// page reads GET /api/resources/{id} and drives install, connect (OAuth link or typed key),
// refresh, tool settings, enable/disable and uninstall.
import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { ArrowRight, ArrowUpRight, Ban, ChevronDown, ChevronRight, CircleCheck, CirclePause, CirclePlay, Ellipsis, Eye, Plug, RefreshCw, Server, Trash2, X } from "lucide-react"
import { toast } from "@/lib/toast"

import { CustomizeAdd } from "@/components/customize-add"
import { scrollToAvailable } from "@/components/customize"
import { CONNECTION_ROW, ConnectionInfo, DetailGrid, DetailHead, DetailTabs, Facts, HeadMore, InfoPanel, MeasuredClamp, openDetail, Panel, PanelRow, Prop, Section, TabPane, useListed } from "@/components/detail"
import { HelpTip } from "@/components/help-tip"
import { McpListEmpty } from "@/components/mcp-list-empty"
import { MenuSelect } from "@/components/menu-select"
import { SETTING_ICON_BUTTON, SETTING_MENU } from "@/components/settings"
import { ScrollArea } from "@/components/ui/scroll-area"
import { byName, IconTip, ListIcons, ListSearch, ListSort, ListToolbar, useListTools } from "@/components/list-toolbar"
import { InlineEmpty, NoMatch, PageEmpty } from "@/components/list-states"
import { ItemCard, ItemGrid, flagged, ItemRow, ListSection, RowMenu } from "@/components/page-table"
import { LogoImg, LogoTile } from "@/components/logo-tile"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenuItem } from "@/components/ui/dropdown-menu"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Switch } from "@/components/ui/switch"
import { lang, tr } from "@/i18n"
import { api, ApiError, errorText } from "@/lib/api"
import { mcpsCatalogQuery, mcpsInstalledQuery } from "@/lib/customize-queries"
import { ACCESS, managedMcpLabel, managedMcpPlugin, managedMcpUrlConflict, mcpExpired, mcpNameFromUrl, mcpState, normalizeMcpName, SOURCE_LABEL, VALID_MCP_NAME, type CatalogEntry, type CatalogPage, type ConfirmationMode, type McpDetail, type McpSession } from "@/lib/mcps"
import { navigate, urlOf } from "@/lib/router"
import { useNavigationGuard } from "@/components/draft-guard"
import { cn, ICON_LINK, TEXT_LINK, WRAP_LINK } from "@/lib/utils"
import { useSession, warm } from "@/session"
import { LoadError, SectionedListSkeleton } from "@/components/list-states"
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
  type Row = { id: string; title: string; summary: string; source: string; managedBy?: string; logo?: string; homepage?: string; detail?: string; status: CatalogEntry["status"]; connected: boolean; installed: boolean; expired?: boolean }
  const mine: Row[] = (installed.data?.resources ?? []).map((r) => ({ id: r.resource_id, title: r.title, summary: known.get(r.resource_id)?.summary ?? "", source: r.source, managedBy: r.managed_by, logo: known.get(r.resource_id)?.logo, homepage: known.get(r.resource_id)?.homepage, detail: r.detail, status: r.status, connected: r.connected, installed: true, expired: mcpExpired(r) }))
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
    onSuccess: (_, r) => { toast.success(tr("已安装 {0}", [r.title]), { description: tr("请在「权限」中管理工具。如需登录，请按提示操作。") }); openDetail("mcps", r.id) },
    onError: (e) => toast.error(errorText(e)),
    onSettled: () => queries.invalidateQueries({ queryKey: ["mcps"] }),
  })
  const [removing, setRemoving] = React.useState<Row | null>(null)
  const toggle = useMutation({
    mutationFn: ({ r, verb }: { r: Row; verb: "enable" | "disable" }) => api(`${path(r.id)}/${verb}`, { method: "POST" }),
    onSuccess: (_, { r, verb }) => toast.success(verb === "enable" ? tr("已启用 {0}", [r.title]) : tr("已停用 {0}", [r.title])),
    onError: (e) => toast.error(errorText(e)),
    onSettled: () => queries.invalidateQueries({ queryKey: ["mcps"] }),
  })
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
              const s = mcpState(r.status, r.connected, r.expired)
              const issue = s.tone === "bad" && r.detail
              const source = SOURCE_LABEL[r.source] ?? r.source
              const host = r.homepage ? r.homepage.replace(/^https?:\/\//, "").replace(/\/.*$/, "") : ""
              const meta = r.managedBy ? managedMcpLabel(r.managedBy) : r.source === "custom" && host ? `${source} · ${host}` : source
              return <ItemRow key={r.id} media={<Logo src={r.logo} title={r.title} />} title={r.title} {...flagged(s, meta, issue)}
                action={(s.tone === "warn" || s.tone === "bad") && write && !r.managedBy ? { label: r.status === "pending_auth" ? tr("连接") : s.tone === "bad" ? tr("查看") : tr("重新连接"), onClick: () => openDetail("mcps", r.id) } : undefined}
                onOpen={() => openDetail("mcps", r.id)} onIntent={() => warm(mcpQuery(r.id))}
                menu={<RowMenu items={write && !r.managedBy ? [
                  r.status === "disabled"
                    ? { label: tr("启用"), icon: CirclePlay, onSelect: () => toggle.mutate({ r, verb: "enable" }) }
                    : { label: tr("停用"), icon: CirclePause, onSelect: () => toggle.mutate({ r, verb: "disable" }) },
                  { label: tr("移除"), icon: Trash2, destructive: true, onSelect: () => setRemoving(r) },
                ] : [{ label: tr("查看详情"), icon: Eye, onSelect: () => openDetail("mcps", r.id) }]} />} />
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
    onSuccess: (r) => { reset(false); toast.success(tr("已注册并安装 {0}", [i]), { description: tr("请在「权限」中管理工具。如需登录，请按提示操作。") }); if (navigateOnSuccess) navigate(`mcps/${r.resource_id}`) },
    onError: (e) => {
      const conflict = e instanceof ApiError ? managedMcpUrlConflict(e.status, e.detail) : null
      if (conflict) setManagedConflict(conflict)
      else toast.error(errorText(e))
    },
    onSettled: () => queries.invalidateQueries({ queryKey: ["mcps"] }),
  })
  const fieldInput = "h-8 w-full rounded-lg border-transparent bg-secondary px-2.5 text-sm font-normal text-foreground focus-visible:border-info-border focus-visible:bg-background focus-visible:ring-0"
  return (
    <Dialog open={open} onOpenChange={(v) => v ? reset(v) : close()}>
      <DialogContent
        showCloseButton={false}
        className="flex max-h-[min(85vh,680px)] w-[calc(100%-2rem)] max-w-xl! flex-col gap-0 overflow-hidden rounded-2xl p-0 max-sm:h-svh max-sm:max-h-svh max-sm:w-full max-sm:max-w-full! max-sm:rounded-none"
      >
        <div className="flex shrink-0 items-center justify-between px-6 pt-5 pb-1.5">
          <DialogTitle className="text-base font-semibold">{tr("添加自定义 MCP")}</DialogTitle>
          <DialogDescription className="sr-only">{tr("输入远程 MCP 服务器的网址进行连接。")}</DialogDescription>
          <DialogClose asChild>
            <Button variant="ghost" size="icon-sm" className={cn(SETTING_ICON_BUTTON, "-mr-1.5")} aria-label={tr("关闭")}>
              <X />
            </Button>
          </DialogClose>
        </div>
        <ScrollArea className="min-h-0 flex-1 [&_[data-slot=scroll-area-scrollbar]]:my-1">
          <form
            id="add-custom-mcp"
            noValidate
            className="flex flex-col gap-4 px-6 pt-1 pb-2 max-sm:px-4"
            onSubmit={(e) => {
              e.preventDefault()
              if (ready && !register.isPending) register.mutate(!!managedConflict)
            }}
          >
            <p className="text-[13px] leading-5 text-muted-foreground">
              {tr("按地址接入一个远程 MCP 服务器。常用的服务可以直接在")}
              <button
                type="button"
                className="mx-0.5 cursor-pointer rounded-sm text-[13px] text-foreground underline decoration-muted-foreground/50 underline-offset-3 transition-colors hover:decoration-foreground outline-none focus-visible:outline-1 focus-visible:outline-info-border"
                onClick={() => close(onBrowseAvailable ?? scrollToAvailable)}
              >{tr("可接入")}</button>
              {tr("里安装。")}
            </p>
            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] items-center gap-x-4 gap-y-1.5 max-sm:grid-cols-1">
                <FieldLabel htmlFor="m-url">{tr("服务器地址")}</FieldLabel>
                <Input
                  id="m-url"
                  autoFocus
                  type="url"
                  value={url}
                  onChange={(e) => { setUrl(e.target.value); setManagedConflict(null) }}
                  disabled={register.isPending}
                  placeholder="https://mcp.example.com/mcp"
                  spellCheck={false}
                  aria-invalid={urlBad || !!managedConflict || undefined}
                  aria-describedby={urlBad || managedConflict ? "m-url-error" : undefined}
                  className={fieldInput}
                />
                {urlBad && <FieldError id="m-url-error" className="col-start-2 text-xs max-sm:col-start-1">{tr("要以 https:// 开头的完整地址。")}</FieldError>}
              </div>
              {managedConflict && (
                <div id="m-url-error">
                  <InfoPanel
                    tone="warn"
                    title={managedConflict.message}
                    body={tr("如需独立凭据，可点击下方「单独添加」。")}
                    actions={
                      <Button size="sm" variant="outline" asChild>
                        <a href={urlOf(managedConflict.route)} onClick={(e) => {
                          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
                          e.preventDefault()
                          close(() => navigate(managedConflict.route))
                        }}>{tr("前往插件页")}<ArrowRight data-icon="inline-end" /></a>
                      </Button>
                    }
                  />
                </div>
              )}
              <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] items-center gap-x-4 gap-y-1.5 max-sm:grid-cols-1">
                <div className="flex items-center gap-1">
                  <FieldLabel htmlFor="m-id">{tr("名称")}</FieldLabel>
                  <HelpTip label={tr("名称")} size="icon-xs" side="top" align="start" className="size-5 text-muted-foreground" contentClassName="w-max max-w-72 px-3 py-2 text-left text-xs leading-5 whitespace-normal">
                    {tr("按地址自动填好，可以改。显示在 MCP 列表里，也是每个工具名的前缀；小写字母、数字和 -。")}
                  </HelpTip>
                </div>
                <InputGroup className="h-8 w-full rounded-lg border-transparent bg-secondary shadow-none has-[[data-slot=input-group-control]:focus-visible]:border-info-border has-[[data-slot=input-group-control]:focus-visible]:bg-background has-[[data-slot=input-group-control]:focus-visible]:ring-0">
                  <InputGroupInput
                    id="m-id"
                    value={nameInput}
                    onChange={(e) => { const value = e.target.value; setId(value); setManualName(!!value) }}
                    placeholder={tr("例如 my-mcp")}
                    spellCheck={false}
                    aria-invalid={idBad || undefined}
                    aria-describedby={idBad ? "m-id-error" : undefined}
                    className="px-2.5 text-sm font-normal"
                  />
                  <InputGroupAddon align="inline-end" className="pr-2.5 text-xs text-muted-foreground tabular-nums">
                    {i.length}/24
                  </InputGroupAddon>
                </InputGroup>
                {idBad && <FieldError id="m-id-error" className="col-start-2 text-xs max-sm:col-start-1">{tr("名称需为 1–24 个字母、数字或连字符，并以字母或数字开头。")}</FieldError>}
              </div>
              <Collapsible className="flex flex-col gap-3 pt-0.5">
                <CollapsibleTrigger className="group/adv flex w-fit items-center gap-1.5 rounded-md py-0.5 text-left text-sm font-medium text-muted-foreground transition-colors hover:text-foreground outline-none focus-visible:ring-1 focus-visible:ring-info-border">
                  <span>{tr("高级选项")}</span>
                  <ChevronDown className="size-3.5 transition-transform group-data-[state=closed]/adv:-rotate-90" />
                </CollapsibleTrigger>
                <CollapsibleContent className="flex flex-col gap-3">
                  <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] items-center gap-x-4 gap-y-1.5 max-sm:grid-cols-1">
                    <div className="flex items-center gap-1">
                      <FieldLabel htmlFor="m-desc">{tr("描述")}</FieldLabel>
                      <HelpTip label={tr("描述")} size="icon-xs" side="top" align="start" className="size-5 text-muted-foreground" contentClassName="w-max max-w-72 px-3 py-2 text-left text-xs leading-5 whitespace-normal">
                        {tr("同一个服务装了不止一个时，Stevin 靠它区分。")}
                      </HelpTip>
                    </div>
                    <Input
                      id="m-desc"
                      value={desc}
                      onChange={(e) => setDesc(e.target.value)}
                      placeholder={tr("公司 GitHub，acme 组织下的仓库")}
                      className={fieldInput}
                    />
                  </div>
                  <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] items-center gap-x-4 gap-y-1.5 max-sm:grid-cols-1">
                    <div className="flex items-center gap-1">
                      <FieldLabel>{tr("认证方式")}</FieldLabel>
                      <HelpTip label={tr("认证方式")} size="icon-xs" side="top" align="start" className="size-5 text-muted-foreground" contentClassName="w-max max-w-72 px-3 py-2 text-left text-xs leading-5 whitespace-normal">
                        {tr("额外的请求头在连接时再填。")}
                      </HelpTip>
                    </div>
                    <MenuSelect
                      value={auth}
                      onValueChange={setAuth}
                      label={tr("认证方式")}
                      className="h-8 w-full rounded-lg border-transparent bg-secondary px-2.5 text-sm font-normal text-foreground hover:bg-secondary/80 dark:bg-secondary"
                      contentClassName={SETTING_MENU}
                      options={[
                        { value: "auto", label: tr("自动（第一次连接时由服务器决定）") },
                        { value: "none", label: tr("不需要") },
                        { value: "bearer", label: "Bearer token" },
                        { value: "oauth", label: "OAuth" },
                      ]}
                    />
                  </div>
                </CollapsibleContent>
              </Collapsible>
            </div>
            <p className="text-xs leading-5 text-muted-foreground">
              {tr("请仅接入受信任的第三方服务器。Stevin 无法控制其提供的工具范围，也无法保证这些工具不会变更。")}
            </p>
          </form>
        </ScrollArea>
        <div className="flex shrink-0 items-center justify-end gap-2 px-6 pt-3 pb-5">
          <Button type="button" variant="secondary" onClick={() => close()}>{tr("取消")}</Button>
          <Button type="submit" form="add-custom-mcp" disabled={!ready || register.isPending}>
            {managedConflict ? tr("单独添加") : tr("注册并安装")}
          </Button>
        </div>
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
    onSuccess: (r, { done }) => {
      if (r?.status === "failed" || r?.status === "invalid") toast.error(r.detail || tr("连接失败"))
      else if (done) toast.success(done, { description: r?.detail || undefined })
    },
    onError: (e) => toast.error(errorText(e)),
    onSettled: refresh,
  })
  const retry = useMutation({
    mutationFn: () => api<{ detail: string; changes: unknown }>(`${path(id)}/test`, { method: "POST" }),
    onSuccess: ({ detail, changes }) => { if (changes) toast.success(tr("已连接")); else toast.error(detail || tr("连接失败")) },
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
  const expired = mcpExpired(m)
  const s = mcpState(m.status, m.connected, expired)
  const plugin = managedMcpPlugin(m.managed_by)
  const groups = m.tool_groups.length ? m.tool_groups : m.tools.length ? [{ access: "data:read", tools: m.tools }] : []
  const listSeparator = lang === "zh" ? "、" : ", "
  if (m.managed_by && plugin) {
    const managedTone = s.tone === "bad" ? "bad" : s.tone === "warn" ? "warn" : "info"
    const managedRows: React.ReactNode[] = groups.map((group, index) => {
      const key = `${group.access}-${index}`
      const expanded = expandedToolGroups[key] ?? false
      return (
        <PanelRow key={`managed-tools-${key}`} className={cn(CONNECTION_ROW, "items-start")}>
          <span className="text-muted-foreground">{tr("{0}工具", [ACCESS[group.access]?.label ?? group.access])}</span>
          <div className="min-w-0">
            <MeasuredClamp clampClassName="line-clamp-3" expanded={expanded} after={(truncated) => expanded
              ? <button type="button" className={cn("mt-1 rounded-sm text-left text-sm outline-none focus-visible:outline-1 focus-visible:outline-info-border", TEXT_LINK)} onClick={() => setExpandedToolGroups((current) => ({ ...current, [key]: false }))}>{tr("收起")}</button>
              : truncated && <button type="button" className={cn("mt-1 rounded-sm text-left text-sm outline-none focus-visible:outline-1 focus-visible:outline-info-border", TEXT_LINK)} onClick={() => setExpandedToolGroups((current) => ({ ...current, [key]: true }))}>{tr("显示全部 {0} 个", [group.tools.length])}</button>}>
              {group.tools.map((tool) => tool.label).join(listSeparator)}
            </MeasuredClamp>
          </div>
        </PanelRow>
      )
    })
    managedRows.push(
      <PanelRow key="managed-auth" className={cn(CONNECTION_ROW, "items-start")}>
        <span className="text-muted-foreground">{tr("授权方式")}</span>
        <span className="min-w-0">{tr("工作区应用安装")}</span>
      </PanelRow>,
    )
    return (
      <div className="flex flex-col gap-8">
        <DetailHead
          media={<LogoImg src={m.logo} size="lg" fallback={<Server />} />}
          title={m.title}
          meta={<><span>{SOURCE_LABEL[m.source] ?? m.source}</span><span>{managedMcpLabel(m.managed_by)}</span></>}
          status={{ tone: s.tone, label: s.label }}
          actions={<Button asChild><a href={urlOf(plugin.route)} onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
            e.preventDefault()
            navigate(plugin.route)
          }}>{plugin.label}<ArrowRight data-icon="inline-end" /></a></Button>}
        />
        <DetailTabs className="-mt-3 -mb-2" value="overview" onValueChange={() => {}} label="MCP"
          tabs={[{ id: "overview" as const, label: tr("概况") }]} />
        <DetailGrid className="gap-x-12 gap-y-8" contentClassName="gap-8" aside={
          <Facts>
            <Prop label={tr("来源")}>{SOURCE_LABEL[m.source] ?? m.source}</Prop>
            <Prop label={tr("授权")}>{tr("工作区应用安装")}</Prop>
            <Prop label={tr("托管来源")}>
              <a href={urlOf(plugin.route)} className={cn("w-fit rounded-sm text-sm outline-none focus-visible:outline-1 focus-visible:outline-info-border", TEXT_LINK)} onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
                e.preventDefault()
                navigate(plugin.route)
              }}>{plugin.label}</a>
            </Prop>
            {m.tools.length > 0 && <Prop label={tr("工具")}>
              <span className="text-sm tabular-nums">{tr("已启用 {0} / {1}", [m.enabled_count, m.tools.length])}</span>
            </Prop>}
          </Facts>
        }>
          {m.summary && <p className="max-w-3xl text-sm leading-6 [overflow-wrap:anywhere]">{m.summary}</p>}
          <InfoPanel
            section={tr("托管说明")}
            tone={managedTone}
            title={managedMcpLabel(m.managed_by)}
            body={s.tone === "bad" && m.detail ? m.detail : tr("连接与权限均在插件页统一管理。")}
            actions={<Button size="sm" variant="outline" asChild><a href={urlOf(plugin.route)} onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
              e.preventDefault()
              navigate(plugin.route)
            }}>{tr("前往插件页")}<ArrowRight data-icon="inline-end" /></a></Button>}
          />
          <ConnectionInfo name={m.title} status={{ tone: s.tone, label: s.label }} hasRows={managedRows.length > 0}>
            {managedRows}
          </ConnectionInfo>
        </DetailGrid>
      </div>
    )
  }
  const enabled = m.status !== "disabled"
  const install = () => act.mutate({ verb: "", body: { resource_id: id }, done: tr("已安装 {0}", [m.title]) })
  const headMoreItems = write && m.installed ? <>
    {m.connected && m.needs_credential && <DropdownMenuItem onSelect={() => { setTab("overview"); if (typed) setSwitching(true); else void connect({ force: true }) }}><RefreshCw />{tr("换一个账号连接")}</DropdownMenuItem>}
    {!enabled && <DropdownMenuItem onSelect={() => act.mutate({ verb: "enable", done: tr("已启用 {0}", [m.title]) })}><CirclePlay />{tr("启用")}</DropdownMenuItem>}
    {enabled && <DropdownMenuItem onSelect={() => act.mutate({ verb: "disable", done: tr("已停用 {0}", [m.title]) })}><CirclePause />{tr("停用")}</DropdownMenuItem>}
    <DropdownMenuItem variant="destructive" onSelect={() => setRemoving(true)}><Trash2 />{tr("移除")}</DropdownMenuItem>
  </> : null
  const failed = m.status === "failed" || m.status === "invalid"
  const connectFormVisible = write && (!m.connected || m.status === "pending_auth" || switching || (expired && typed))
  const scrollToConnect = () => {
    const section = document.getElementById("connect")
    section?.scrollIntoView({ behavior: "smooth", block: "center" })
    requestAnimationFrame(() => section?.querySelector<HTMLElement>("input:not(:disabled), button:not(:disabled)")?.focus())
  }
  const reconnect = () => {
    if (!typed) return void connect({ force: true })
    setTab("overview")
    requestAnimationFrame(scrollToConnect)
  }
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
  const cardConnected = m.connected && m.status !== "pending_auth" && !expired
  const installPermissionReason = tr("添加此服务器需要 MCP 管理权限。")
  const connectionAction = !m.installed
    ? write
      ? <Button variant="secondary" disabled={act.isPending} onClick={install}>{tr("连接")}</Button>
      : <IconTip label={installPermissionReason}><Button type="button" variant="secondary" aria-label={tr("连接")} aria-disabled="true" data-disabled="">{tr("连接")}</Button></IconTip>
    : expired && write && !connecting
      ? <Button variant="secondary" onClick={reconnect}>{tr("重新连接")}</Button>
    : failed && write && !connecting && !connectFormVisible
      ? <Button variant="secondary" disabled={retry.isPending} onClick={() => retry.mutate()}>{tr("重试")}</Button>
    : cardConnected
      ? headMoreItems && <HeadMore>{headMoreItems}</HeadMore>
      : connectFormVisible
        ? <Button variant="secondary" disabled={connecting} onClick={scrollToConnect}>{tr("连接")}</Button>
        : null
  const connectionRows: React.ReactNode[] = []
  if (m.connected && m.credential) connectionRows.push(<PanelRow key="account" className={cn(CONNECTION_ROW, "items-start")}>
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
        status={m.installed && !(expired && write) ? { tone: s.tone, label: s.label } : undefined}
        actions={m.installed
          ? write && headMoreItems && <div className="flex items-center gap-2">
              <HeadMore>{headMoreItems}</HeadMore>
              {expired && <Button disabled={connecting} onClick={reconnect}>{tr("重新连接")}</Button>}
            </div>
          : write
            ? <Button disabled={act.isPending} onClick={install}>{tr("添加")}</Button>
            : <IconTip label={installPermissionReason}><Button type="button" aria-label={tr("添加")} aria-disabled="true" data-disabled="">{tr("添加")}</Button></IconTip>}
      />
      <DetailTabs className="-mt-3 -mb-2" value={m.installed ? tab : "overview"} onValueChange={setTab} label="MCP"
        tabs={m.installed ? [{ id: "overview" as const, label: tr("概况") }, { id: "permissions" as const, label: tr("权限") }] : [{ id: "overview" as const, label: tr("概况") }]} />
      {m.installed && <TabPane active={tab === "permissions"}><McpToolsPanel m={m} editable={policy} onSaved={refresh} /></TabPane>}
      <TabPane active={!m.installed || tab === "overview"}>
        <DetailGrid className="gap-x-12 gap-y-8" aside={
          <Facts>
            <Prop label={tr("来源")}>{SOURCE_LABEL[m.source] ?? m.source}</Prop>
            <Prop label={tr("授权")}>{authorization}</Prop>
            {moreInfo}
          </Facts>
        }>
          {m.summary && <p className="max-w-3xl text-sm leading-6 [overflow-wrap:anywhere]">{m.summary}</p>}
          {m.installed && <>
            <ConnectSessionNote session={session} />
            {connectFormVisible && <div id="connect"><ConnectForm m={m} busy={connecting} onConnect={(fields) => { void connect({ fields, force: switching || expired }); setSwitching(false) }} /></div>}
          </>}
          <ConnectionInfo name={m.title} status={connectionStatus} note={expired && connectionStatus === s ? tr("Stevin 已失去访问权限，重新连接后即可继续使用。") : (failed && connectionStatus === s && m.detail) || undefined} actions={connectionAction} hasRows={connectionRows.length > 0} hint={!m.installed ? tr("添加后，如有登录提示，请先完成登录。") : undefined}>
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

type ToolSettings = { tools?: Record<string, boolean>; confirmation_mode?: ConfirmationMode }

export function McpToolsPanel({ m, editable, onSaved, managedPath }: {
  m: McpDetail
  editable: boolean
  onSaved: () => void
  managedPath?: string
}) {
  const { can } = useSession()
  const resourcePath = managedPath ?? path(m.resource_id)
  const refresh = useMutation({
    mutationFn: () => api<{ detail: string; changes: { added: number; changed: number; removed: number } | null }>(
      `${resourcePath}/test`,
      { method: "POST" },
    ),
    onSuccess: ({ detail, changes }) => {
      if (!changes) toast.error(detail || tr("连接失败"))
      else toast.success(tr("新增 {0}，变更 {1}，移除 {2}", [changes.added, changes.changed, changes.removed]))
    },
    onError: (e) => toast.error(errorText(e)),
    onSettled: onSaved,
  })
  const save = useMutation({
    mutationFn: (body: ToolSettings) =>
      api(`${resourcePath}/tools`, { method: "PATCH", body }),
    onError: (e) => toast.error(errorText(e)),
    onSettled: onSaved,
  })
  return <McpToolControls m={m} editable={editable} saving={save.isPending} refreshing={refresh.isPending}
    onRefresh={can("resources:write") && m.status !== "disabled" ? () => refresh.mutate() : undefined}
    showRefresh={can("resources:write")} onSave={save.mutate} />
}

export function McpToolControls({ m, editable, saving, refreshing, showRefresh, onRefresh, onSave }: {
  m: Pick<McpDetail, "installed" | "connected" | "confirmation_mode" | "refreshed_at" | "tools" | "tool_groups">
  editable: boolean
  saving?: boolean
  refreshing?: boolean
  showRefresh: boolean
  onRefresh?: () => void
  onSave: (body: ToolSettings) => void
}) {
  const [expandedTools, setExpandedTools] = React.useState<Record<string, boolean>>({})
  const modes: { value: ConfirmationMode; label: string }[] = [
    { value: "always", label: tr("每次都确认") },
    { value: "writes", label: tr("写入和删除时确认") },
    { value: "deletes", label: tr("仅删除时确认") },
  ]
  const groups = m.tool_groups.length ? m.tool_groups : [{ access: "data:read", tools: m.tools }]
  const firstGroup = groups.find((g) => g.tools.length > 0)?.access
  return (
    <div className="flex flex-col gap-6">
      {m.installed && (
        <Panel>
          <PanelRow className="gap-4 py-3 max-sm:flex-col max-sm:items-start max-sm:gap-2.5">
            <div className="min-w-0 flex-1">
              <p className="text-sm leading-5 font-medium text-foreground">{tr("执行确认")}</p>
              <p className="mt-0.5 text-[13px] leading-5 text-muted-foreground">
                {tr("工具首次调用或定义更新后，会在对话或任务中要求确认。")}
              </p>
            </div>
            <MenuSelect
              size="sm"
              align="end"
              label={tr("执行确认")}
              value={m.confirmation_mode}
              options={modes}
              disabled={!editable || saving}
              className="shrink-0 bg-background text-[13px] dark:bg-background"
              onValueChange={(value) => {
                const mode = modes.find((mode) => mode.value === value)
                if (mode) onSave({ confirmation_mode: mode.value })
              }}
            />
          </PanelRow>
          {(showRefresh || m.refreshed_at) && (
            <PanelRow className="gap-4 py-3 max-sm:flex-col max-sm:items-start max-sm:gap-2.5">
              <div className="min-w-0 flex-1">
                <p className="text-sm leading-5 font-medium text-foreground">{tr("工具同步")}</p>
                <p className="mt-0.5 text-[13px] leading-5 text-muted-foreground tabular-nums">
                  {m.refreshed_at
                    ? <time dateTime={m.refreshed_at}>{tr("上次刷新：{0}", [new Date(m.refreshed_at).toLocaleString(lang)])}</time>
                    : tr("从服务器获取最新的工具列表和参数定义。")}
                </p>
              </div>
              {showRefresh && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="shrink-0 bg-background text-[13px] dark:bg-background"
                  disabled={refreshing || !onRefresh}
                  onClick={onRefresh}
                >
                  <RefreshCw data-icon="inline-start" className={cn(refreshing && "animate-spin")} />
                  {tr("刷新工具")}
                </Button>
              )}
            </PanelRow>
          )}
        </Panel>
      )}
      {!m.tools.length && <InlineEmpty>{m.connected ? tr("这个服务器还没有报告任何工具。") : tr("连接账号后可查看工具。")}</InlineEmpty>}
      <div className="flex flex-col gap-6">
        {groups.map((g) => {
          const meta = ACCESS[g.access] ?? { label: g.access, hint: "" }
          const rows = g.tools
          if (!rows.length) return null
          const n = g.tools.filter((t) => t.enabled).length
          const mode = n === g.tools.length ? "allow" : n === 0 ? "deny" : "custom"
          const setMode = (v: string) => {
            if (v === "allow" || v === "deny") {
              onSave({ tools: Object.fromEntries(rows.map((t) => [t.name, v === "allow"])) })
            }
          }
          return (
            <Collapsible key={g.access} defaultOpen={g.access === firstGroup} className="flex min-w-0 flex-col gap-2">
              <div className="flex min-h-8 items-center gap-3">
                <div className="flex min-w-0 flex-1 items-center gap-1">
                  <CollapsibleTrigger className="group/tg flex min-w-0 items-center gap-1.5 text-left text-sm leading-5 font-semibold text-foreground">
                    <span>{meta.label}</span>
                    <span className="text-xs font-normal text-muted-foreground tabular-nums">{n}/{g.tools.length}</span>
                    <ChevronDown className="size-3.5 shrink-0 text-muted-foreground transition-transform group-data-[state=closed]/tg:-rotate-90" />
                  </CollapsibleTrigger>
                  {meta.hint && <HelpTip size="icon-xs" label={meta.label}>{meta.hint}</HelpTip>}
                </div>
                {editable && g.access !== "data:delete" && (
                  <MenuSelect size="sm" align="end" value={mode} onValueChange={setMode} disabled={saving} label={tr("{0}工具", [meta.label])} className="min-w-28 bg-background text-[13px] dark:bg-background"
                    options={[
                      {
                        value: "allow",
                        label: tr("全部允许"),
                        icon: <CircleCheck className="size-3.5 text-muted-foreground" />,
                        selected: <span className="flex items-center gap-1.5"><CircleCheck className="size-3.5 text-muted-foreground" /><span>{tr("全部允许")}</span></span>,
                      },
                      {
                        value: "deny",
                        label: tr("全部拒绝"),
                        icon: <Ban className="size-3.5 text-muted-foreground" />,
                        selected: <span className="flex items-center gap-1.5"><Ban className="size-3.5 text-muted-foreground" /><span>{tr("全部拒绝")}</span></span>,
                      },
                      {
                        value: "custom",
                        label: tr("自定义"),
                        icon: <Ellipsis className="size-3.5 text-muted-foreground" />,
                        selected: <span className="flex items-center gap-1.5"><Ellipsis className="size-3.5 text-muted-foreground" /><span>{tr("自定义")}</span></span>,
                        disabled: true,
                      },
                    ]} />
                )}
              </div>
              <CollapsibleContent>
                <Panel className="px-0">
                {rows.map((t) => {
                  const isOpen = !!expandedTools[t.name]
                  const toggleOpen = () => setExpandedTools((current) => ({ ...current, [t.name]: !current[t.name] }))
                  return (
                    <div
                      key={t.name}
                      className={cn(
                        "border-t border-border/70 px-4 py-2 transition-colors first:border-t-0",
                        isOpen ? "bg-muted/35" : "hover:bg-muted/50",
                      )}
                    >
                      <div className="grid min-w-0 grid-cols-[14rem_minmax(0,1fr)_auto] items-start gap-x-5 max-sm:grid-cols-[minmax(0,1fr)_auto] max-sm:gap-x-3 max-sm:gap-y-1">
                        <button
                          type="button"
                          onClick={toggleOpen}
                          className="w-56 shrink-0 truncate text-left text-[13.5px] leading-6 font-normal text-foreground max-sm:col-start-1 max-sm:row-start-1 max-sm:w-auto"
                          title={t.name}
                        >
                          {t.label}
                        </button>
                        <button
                          type="button"
                          onClick={toggleOpen}
                          className={cn("flex min-w-0 text-left max-sm:col-start-1 max-sm:row-start-2 max-sm:w-full", isOpen ? "flex-col items-start gap-1" : "items-center gap-2")}
                        >
                          <span className={cn("min-w-0 text-[13px] leading-6 text-muted-foreground", isOpen ? "whitespace-pre-wrap [overflow-wrap:anywhere]" : "truncate")}>
                            {t.description}
                          </span>
                        </button>
                        <div className="flex h-6 shrink-0 items-center gap-1.5 max-sm:col-start-2 max-sm:row-span-2 max-sm:row-start-1">
                          <Switch checked={t.enabled} disabled={!editable || saving} aria-label={tr("允许 Stevin 使用 {0}", [t.label])}
                            onCheckedChange={(v) => onSave({ tools: { [t.name]: v } })} />
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            className="size-6 shrink-0 text-muted-foreground hover:bg-transparent hover:text-foreground"
                            aria-expanded={isOpen}
                            aria-label={isOpen ? tr("收起") : tr("展开")}
                            onClick={toggleOpen}
                          >
                            <ChevronRight className={cn("size-3.5 transition-transform", isOpen && "rotate-90")} />
                          </Button>
                        </div>
                      </div>
                      {isOpen && (
                        <div className="mt-2 pb-1 grid grid-cols-[14rem_minmax(0,1fr)] items-baseline gap-x-5 gap-y-1 text-[13px] leading-5 max-sm:grid-cols-1">
                          <span className="text-muted-foreground">{tr("工具名称")}</span>
                          <code className="font-mono text-xs text-foreground [overflow-wrap:anywhere]">{t.name}</code>
                        </div>
                      )}
                    </div>
                  )
                })}
                </Panel>
              </CollapsibleContent>
            </Collapsible>
          )
        })}
      </div>
      {!editable && <p className="text-xs text-muted-foreground">{tr("管理工具需要「资源策略」权限。")}</p>}
    </div>
  )
}
