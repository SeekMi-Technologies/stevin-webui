// The integrations page on core's data: the list polls GET /api/integrations, an integration's
// own page polls GET /api/integrations/{id} (2.5 s, as core's page does) and acts through core's
// connect / disconnect / publish / sso / probe routes. The words for each state are core's own
// (console/locales), carried over.
import { useUrlState } from "@/lib/url-state"
import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Copy, Eye, RefreshCw, Trash2, Unplug } from "lucide-react"
import { toast } from "@/lib/toast"
import { McpToolsPanel } from "@/pages/mcps-live"
import { CONNECTION_ROW, ConnectionInfo, DetailGrid, DetailHead, DetailTabs, Facts, HeadMore, InfoPanel, MeasuredClamp, Meta, openDetail, PanelRow, Prop, Section, TabPane } from "@/components/detail"
import { IconTip } from "@/components/list-toolbar"
import { ItemCard, flagged, ItemRow, RowMenu } from "@/components/page-table"
import { LogoImg, LogoTile } from "@/components/logo-tile"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator } from "@/components/ui/dropdown-menu"
import { cn, TEXT_LINK } from "@/lib/utils"
import { lang, tr } from "@/i18n"
import { urlOf } from "@/lib/router"
import { api, ApiError, errorText } from "@/lib/api"
import { usePersonName } from "@/lib/people"
import { integrationQuery, integrationsListQuery } from "@/lib/customize-queries"
import { integrationPollInterval } from "@/lib/polling"
import { authorizationOf, canManageConnection, connectRedirect, slackLostAccess, stateOf, usesAppInstall, type ConnectSession, type Provider } from "@/lib/integrations"
import { mcpExpired, mcpState } from "@/lib/mcps"
import type { PluginEntry, PluginSource } from "@/lib/plugin-entries"
import { useSession, warm } from "@/session"
import { LoadError } from "@/components/list-states"
import { DetailSkeleton } from "@/components/detail"
import { PluginDescription } from "@/components/plugin-description"
import { blockedReasonFor, BUILTIN_ICON, BUILTIN_SHORT, fieldOf, INFO_LABEL, INFO_VALUE, kindOf, LIST_SEPARATOR, logoFallback, logoSrc, SHORT } from "@/components/integration-shared"
import { DefaultRepo, Grants, SettingsForm, Tools, type ToolSurface } from "@/components/integration-settings"
import { ConnectBlock, PluginConnectionInfo, PublishBanner, SessionBanner, SsoBanner } from "@/components/integration-connect"

type SlackNote = { title: string; body?: string; tone: "bad" | "info"; uninstall?: boolean }
const slackNote = (detail: string | null | undefined, result: string): SlackNote | null => {
  if (result === "cancelled") return {
    title: tr("已取消 Slack 授权"),
    body: tr("没有任何改动，可以随时重新连接。"),
    tone: "info",
  }
  if (detail === "Slack authorization expired. Try again." || (!detail && result === "expired")) return {
    title: tr("Slack 授权链接已失效"),
    body: tr("授权已超时，请重新发起。"),
    tone: "bad",
  }
  if (detail === "Slack authorization was not completed. Try again." || (!detail && result === "failed")) return {
    title: tr("Slack 授权未完成"),
    body: tr("请重新开始授权。"),
    tone: "bad",
  }
  if (detail === "This Slack workspace is already connected to another Stevin organization. Uninstall Slack there first."
    || (!detail && result === "taken")) return {
    title: tr("该 Slack 工作区已绑定到其他 Stevin 工作区"),
    body: tr("请先在对应工作区的 Slack 插件页卸载 Stevin，再返回此处添加。"),
    tone: "bad",
  }
  if (detail === "Reconnect the Slack workspace this organization already installed.") return {
    title: tr("选错了 Slack 工作区"),
    body: tr("请重新授权，并在 Slack 页面选择之前已绑定的那个工作区；如需更换其他工作区，请先卸载 Slack 应用。"),
    tone: "bad",
  }
  if (detail === "Could not complete Slack installation.") return {
    title: tr("Slack 安装未完成"),
    body: tr("请重新开始授权。"),
    tone: "bad",
  }
  if (detail === "Slack installation saved. Retry connecting the channel.") return {
    title: tr("Slack 已安装，但还没有连上"),
    body: tr("请点击「添加」重试。"),
    tone: "bad",
  }
  if (detail === "Slack no longer accepts this installation. Connect Slack again.") return {
    title: tr("Slack 不再接受这次安装"),
    body: tr("Stevin 已失去访问权限，重新连接后即可继续使用。"),
    tone: "bad",
  }
  if (detail === "Slack no longer accepts this installation. Uninstall Slack, then add it again.") return {
    title: tr("Slack 不再接受这次安装"),
    body: tr("请先卸载 Slack 应用，再重新添加。"),
    tone: "bad",
    uninstall: true,
  }
  if (detail === "Another Owner restarted the Slack authorization.") return {
    title: tr("另一位所有者重新发起了 Slack 授权"),
    body: tr("之前的授权链接已失效。"),
    tone: "bad",
  }
  if (detail) return { title: tr("连接失败"), body: detail, tone: "bad" }
  return null
}
export const label = (zh: string) => tr(zh)
const yours = (p: Provider) => p.connected || (p.id === "slack" && p.status === "installed") || (!!p.session && p.session.state !== "done")

function Logo({ p, size }: { p: Provider; size?: "default" | "lg" }) {
  return <LogoTile size={size}><LogoImg src={logoSrc(p)} size={size} fallback={logoFallback(p)} /></LogoTile>
}

function useConnect() {
  const queries = useQueryClient()
  return useMutation({
    mutationFn: ({ provider, body, restart }: { provider: Pick<Provider, "id" | "private_connect">; body?: Record<string, string>; restart?: boolean }) =>
      api<ConnectSession>(`/api/${provider.id}/connect${restart ? "?restart=1" : ""}`, { method: "POST", body }),
    onSuccess: (session, { provider }) => {
      const url = connectRedirect(provider, session)
      if (url) window.location.assign(url)
      else if (session.state === "error" && session.detail) toast.error(session.detail)
    },
    onError: (e) => toast.error(errorText(e, { preferDetail: true })),
    onSettled: () => queries.invalidateQueries({ queryKey: ["integrations"] }),
  })
}
// The grey line under a plugin's name in a list: its kind and how much it can do.
function metaOf(p: Provider): string {
  if (BUILTIN_SHORT[p.id]) return [tr("内置"), tr(BUILTIN_SHORT[p.id])].join(" · ")
  if (p.id !== "slack" && SHORT[p.id]) return tr(SHORT[p.id])
  return [kindOf(p), !(p.id in BUILTIN_ICON) && p.permissions?.length ? tr("{0} 项能力", [p.permissions.length]) : ""].filter(Boolean).join(" · ")
}

export function LiveIntegrationsPage({ sub }: { sub?: string }) {
  return sub ? <LiveIntegration id={sub} /> : null
}


type Removal = { p: Provider; kind: "disconnect" | "forget" }
const canDisconnect = (p: Provider) => p.connectable && (p.connected || (p.id === "slack" && p.status === "installed")) && p.disconnectable !== false

function RemovalDialog({ removal, onClose, onConfirm }: { removal: Removal | null; onClose: () => void; onConfirm: (to: { path: string; done: string }) => void }) {
  if (!removal) return null
  const { p, kind } = removal
  const slack = p.id === "slack"
  const forget = kind === "forget"
  return (
    <AlertDialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{forget || slack ? tr("移除 {0}？", [p.title]) : tr("断开 {0}？", [p.title])}</AlertDialogTitle>
          <AlertDialogDescription>{forget ? tr("只会解除与当前工作区的关联。外部应用仍会保留。")
            : slack ? tr("会从 Slack 工作区卸载 Stevin 应用、撤销它的 token，并解除 Slack 工作区和当前 Stevin 工作区的绑定；之后可以重新添加任意工作区。已关联的 Slack 账号会保留。")
            : usesAppInstall(p) ? tr("断开后，Stevin 将停止使用此安装。要卸载应用，请前往应用提供方。")
            : tr("断开后 Stevin 不再能用它，依赖它的自动化会失败。凭据保留在服务器上，重新连接时可以直接用。")}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{tr("取消")}</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={() => { onClose(); onConfirm({ path: forget ? "forget-installation" : "disconnect", done: forget || slack ? tr("已移除 {0}", [p.title]) : tr("已断开 {0}", [p.title]) }) }}>
            {forget || slack ? tr("移除") : tr("断开连接")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

export function usePluginEntries(enabled: boolean): PluginSource {
  const queries = useQueryClient()
  const [removal, setRemoval] = React.useState<Removal | null>(null)
  const remove = useMutation({
    mutationFn: ({ id, path }: { id: string; path: string; done: string }) => api(`/api/${id}/${path}`, { method: "POST" }),
    onSuccess: (_, { done }) => toast.success(done),
    onError: (e) => toast.error(errorText(e, { preferDetail: true })),
    onSettled: () => queries.invalidateQueries({ queryKey: ["integrations"] }),
  })
  const { can, me } = useSession()
  const list = useQuery({
    ...integrationsListQuery(lang),
    enabled,
    refetchOnWindowFocus: true,
    refetchInterval: (q) => q.state.error && !q.state.data ? false : integrationPollInterval(q.state.data?.integrations ?? []),
  })
  const connect = useConnect()
  const row = (p: Provider) => {
    const manage = canManageConnection(p, can, me.user.role)
    const state = stateOf(p, label)
    const s = state.tone === "bad" || state.tone === "warn" ? state
      : p.reauthorize ? { tone: "warn", label: tr("需要重新授权") }
      : p.sso?.error || p.publish?.error ? { tone: "warn", label: label("需要处理") } : state
    const issue = slackLostAccess(p) ? undefined : p.session?.state === "error"
      ? p.id === "slack" ? slackNote(p.session.detail, "")?.title : p.session.detail
      : p.sso?.error || p.publish?.error
    const meta = [p.info?.account || p.info?.workspace, metaOf(p)].filter(Boolean).join(" · ")
    return { attention: s.tone === "warn" || s.tone === "bad", node: <ItemRow key={p.id} media={<Logo p={p} />} title={p.title} {...flagged(s, meta, issue)}
      action={(s.tone === "warn" || s.tone === "bad") && p.connectable && !p.blocked_by && manage ? {
        label: s.label === label("需要处理") && !p.session ? tr("查看") : tr("重新连接"),
        pending: connect.isPending && connect.variables.provider.id === p.id,
        onClick: p.form?.length || p.link_mode === "copy" || (!p.session && !p.reauthorize && !(p.mcp && mcpExpired(p.mcp))) || (slackLostAccess(p) && !!slackNote(p.session?.detail, "")?.uninstall)
          ? () => openDetail("integrations", p.id)
          : () => connect.mutate({ provider: p, restart: true }),
      } : undefined}
      onOpen={() => openDetail("integrations", p.id)} onIntent={() => warm(integrationQuery(p.id, lang))}
      menu={<RowMenu items={manage && (canDisconnect(p) || p.can_forget_installation) ? [
        ...(canDisconnect(p) ? [{ label: p.id === "slack" ? tr("移除") : tr("断开连接"), icon: p.id === "slack" ? Trash2 : Unplug, destructive: p.id === "slack", onSelect: () => setRemoval({ p, kind: "disconnect" }) }] : []),
        ...(p.can_forget_installation ? [{ label: tr("移除"), icon: Trash2, destructive: true, onSelect: () => setRemoval({ p, kind: "forget" }) }] : []),
      ] : [{ label: tr("查看详情"), icon: Eye, onSelect: () => openDetail("integrations", p.id) }]} />} /> }
  }
  const card = (p: Provider) => {
    const canAdd = p.connectable && canManageConnection(p, can, me.user.role)
    const installApp = usesAppInstall(p)
    const actionLabel = installApp ? tr("连接 {0} App", [p.title]) : tr("连接 {0}", [p.title])
    const disabledReason = p.blocked_by ? blockedReasonFor(p) : undefined
    const cardMeta = [
      BUILTIN_SHORT[p.id] ? tr("内置") : (p.id !== "slack" && SHORT[p.id]) ? "" : metaOf(p),
      p.blocked_by ? tr("与{0}互斥", [p.blocked_by]) : "",
    ].filter(Boolean).join(" · ") || undefined
    return <ItemCard key={p.id}
      media={<span className={cn(p.blocked_by && "opacity-60")}><Logo p={p} /></span>}
      title={p.title}
      meta={cardMeta}
      desc={BUILTIN_SHORT[p.id] ? tr(BUILTIN_SHORT[p.id]) : SHORT[p.id] ? tr(SHORT[p.id]) : p.description}
      onOpen={() => openDetail("integrations", p.id)} onIntent={() => warm(integrationQuery(p.id, lang))}
      action={canAdd ? { label: actionLabel, pending: installApp && connect.isPending && connect.variables.provider.id === p.id,
        onClick: p.blocked_by ? () => {} : installApp
          ? () => connect.mutate({ provider: p, restart: p.session?.state === "pending" })
          : () => openDetail("integrations", p.id), disabledReason } : undefined} />
  }
  // Another list may have read them already: a list that is off still shows none.
  const entries = (enabled ? list.data?.integrations ?? [] : []).map((p): PluginEntry => {
    const base = { key: `integrations:${p.id}`, base: "integrations" as const, title: p.title, url: urlOf(`integrations/${p.id}`),
      text: `${p.title} ${p.description} ${p.info?.account ?? ""} ${p.info?.workspace ?? ""}` }
    if (!yours(p)) return { ...base, group: "available", render: () => card(p) }
    const { attention, node } = row(p)
    return { ...base, group: "team", attention, render: () => node }
  })
  return {
    entries,
    ready: !enabled || !!list.data,
    error: list.data ? null : list.error,
    retry: () => void list.refetch(),
    dialogs: <RemovalDialog removal={removal} onClose={() => setRemoval(null)} onConfirm={(to) => { if (removal) remove.mutate({ id: removal.p.id, ...to }) }} />,
  }
}

function LiveIntegration({ id }: { id: string }) {
  const personName = usePersonName()
  const { can, me } = useSession()
  const queries = useQueryClient()
  const [slackResult, setSlackResult] = useUrlState("slack_install", "")
  const query = useQuery({
    ...integrationQuery(id, lang),
    refetchOnWindowFocus: true,
    refetchInterval: (q) => q.state.error && !q.state.data ? false : integrationPollInterval([q.state.data]),
  })
  const write = canManageConnection({ id, private_connect: query.data?.private_connect }, can, me.user.role)
  const connect = useConnect()
  const refresh = () => queries.invalidateQueries({ queryKey: ["integrations"] })
  const post = useMutation({
    mutationFn: ({ path, body }: { path: string; body?: unknown; done?: string }) => api(`/api/${id}/${path}`, { method: "POST", body }),
    onSuccess: (_, { done }) => { if (done) toast.success(done) },
    onError: (e) => toast.error(errorText(e, { preferDetail: true })),
    onSettled: refresh,
  })
  const [removing, setRemoving] = React.useState<Removal["kind"] | null>(null)
  const [tab, setTab] = React.useState<"overview" | "permissions">("overview")
  const hasToolSurface = !query.data?.mcp && (!!query.data?.has_tool_catalog || !!query.data?.tool_choice)
  const canReadTools = hasToolSurface && can("tools:read")
  const tools = useQuery({ queryKey: ["integrations", "tools", id], queryFn: () => api<ToolSurface>(`/api/${id}/tools`), staleTime: 60_000, enabled: canReadTools, retry: query.data?.connected ? undefined : false })
  const hasTools = !!query.data?.connected && canReadTools
  // Core's page probes the live granted scopes once on load; the poll then reads what it stored.
  const probed = React.useRef(false)
  const p = query.data
  React.useEffect(() => {
    if (!p || probed.current || !write || !p.connected || p.permissions === null) return
    probed.current = true
    void api(`/api/${id}/permissions/probe`, { method: "POST" }).then(refresh, () => {})
  })

  if (query.error && !p) return (
    <LoadError title={query.error instanceof ApiError && query.error.status === 404 ? tr("未找到该插件") : tr("插件加载失败")} error={query.error} />
  )
  if (!p) return <DetailSkeleton />
  const slack = id === "slack"
  const installApp = usesAppInstall(p)
  const appActionLabel = tr("连接 {0} App", [p.title])
  const managedToolsTitle = tr("{0} 工具", [p.title])
  const s = slack && slackResult === "cancelled" && !p.connected
    ? { tone: "idle" as const, label: label("未连接") }
    : stateOf(p, label)
  const slackNotice = slack && !p.connected && (p.session?.state === "error" || ["expired", "taken", "cancelled", "failed"].includes(slackResult))
    ? slackNote(p.session?.state === "error" ? p.session.detail : undefined, slackResult)
    : null
  const uninstallRequired = !!slackNotice?.uninstall
  const lostAccess = slackLostAccess(p) && !uninstallRequired
  const canConnect = write && p.connectable && !p.blocked_by && !uninstallRequired
  const pending = p.session?.state === "pending" || p.session?.state === "starting" || p.session?.state === "committing"
  const blockedReason = blockedReasonFor(p)
  const connectionPermissionReason = p.private_connect === true
    ? tr("需要插件管理和安装权限。")
    : slack
    ? tr("只有所有者可以把 Stevin 添加到 Slack。")
    : tr("连接此插件需要插件管理权限。")
  // Connected once, and refused or failing since: the same connect, offered as 重新连接.
  const expired = !!p.mcp && mcpExpired(p.mcp)
  const repair = p.connected && (p.session?.state === "error" || expired)
  const connectionNote = lostAccess || expired ? tr("Stevin 已失去访问权限，重新连接后即可继续使用。")
    : repair ? (slack ? slackNote(p.session?.detail, "")?.body : p.session?.detail) || undefined : undefined
  const headConnect = (!p.connected || (repair && write)) && p.connectable && !p.blocked_by && !uninstallRequired
  const headBlocked = !p.connected && ((!write && p.connectable) || (write && (!!p.blocked_by || uninstallRequired)))
  const blockedTip = !write ? connectionPermissionReason : uninstallRequired ? tr("请先卸载 Slack 应用，再重新添加。") : blockedReason
  const scrollToConnect = () => {
    const section = document.getElementById("connect")
    section?.scrollIntoView({ behavior: "smooth", block: "center" })
    requestAnimationFrame(() => section?.querySelector<HTMLElement>("input:not(:disabled), button:not(:disabled)")?.focus())
  }
  const startConnect = () => {
    if (slack) setSlackResult("")
    connect.mutate({ provider: p, restart: repair || (installApp && pending) })
  }
  const connecting = connect.isPending || (!installApp && pending)
  // The form, and the link a started connect waits on, are in 概况.
  const runConnectAction = () => {
    setTab("overview")
    if (p.form?.length || p.link_mode === "copy") requestAnimationFrame(scrollToConnect)
    else startConnect()
  }
  const renderConnectButton = (location: "head" | "connection") => {
    const inCard = location === "connection"
    const variant = inCard ? "secondary" : "default"
    const buttonLabel = lostAccess || repair ? tr("重新连接") : installApp ? appActionLabel : inCard ? tr("连接") : tr("添加")
    if (headBlocked) return <IconTip label={blockedTip}>
      <Button type="button" size={inCard ? undefined : "default"} variant={variant} aria-label={buttonLabel} aria-disabled="true" data-disabled="">
        {buttonLabel}
      </Button>
    </IconTip>
    if (!headConnect) return null
    return <Button type="button" size={inCard ? undefined : "default"} variant={variant} disabled={connecting} onClick={runConnectAction}>
      {buttonLabel}
    </Button>
  }
  const managePermissionLabel = p.private_connect === true ? connectionPermissionReason : slack
    ? tr("仅所有者可操作")
    : tr("需要插件管理权限")
  const canShowDisconnect = canDisconnect(p)
  const canForget = p.can_forget_installation === true && write
  const headMoreItems = canShowDisconnect || canForget ? <>
    {canShowDisconnect && <>
      {!write && <DropdownMenuLabel className="font-normal">{managePermissionLabel}</DropdownMenuLabel>}
      {p.connected && !p.form && !repair && <><DropdownMenuItem disabled={!write} onSelect={() => { if (slack) setSlackResult(""); connect.mutate({ provider: p, restart: true }) }}><RefreshCw />{tr("重新连接")}</DropdownMenuItem><DropdownMenuSeparator /></>}
      <DropdownMenuItem variant={slack ? "destructive" : "default"} disabled={!write} onSelect={() => setRemoving("disconnect")}>{slack ? <Trash2 /> : <Unplug />}{slack ? tr("移除") : tr("断开连接")}</DropdownMenuItem>
    </>}
    {canForget && <>
      <DropdownMenuItem variant="destructive" disabled={post.isPending} onSelect={() => setRemoving("forget")}><Trash2 />{tr("移除")}</DropdownMenuItem>
    </>}
  </> : null
  const formFields = p.id === "feishu" || p.id === "lark"
    ? ["App ID", "App Secret"]
    : p.form?.map((key) => fieldOf(key).label)
  const authorization = authorizationOf(
    formFields?.length
      ? { type: "form", fields: formFields }
      : slack
        ? { type: "link", providerId: "slack" }
        : p.id in BUILTIN_ICON || !p.connectable
          ? { type: "none" }
          : { type: "link" },
    LIST_SEPARATOR,
  )
  const hasCapabilities = p.connected && p.permissions !== null
  const hasPermissions = hasCapabilities || hasTools || !!p.mcp
  const pane = tab === "permissions" && hasPermissions ? "permissions" : "overview"

  const standaloneManagedTools = !!p.mcp && !hasCapabilities && !hasTools

  return (
    <div className="flex flex-col gap-8">
      <DetailHead
        media={<LogoImg src={logoSrc(p)} size="lg" fallback={logoFallback(p)} />}
        title={p.title}
        // Who it is from, then its kind, under the name. Every
        // plugin ships with Stevin; what a workspace adds itself is an MCP.
        meta={<><span>{tr("Stevin 官方")}</span><span>{SHORT[p.id] ? tr(SHORT[p.id]) : kindOf(p)}</span></>}
        status={(s.tone === "idle" && (headConnect || headBlocked)) || ((s.tone === "warn" || s.tone === "bad") && headConnect) ? undefined : { tone: s.tone, label: s.label }}
        actions={(() => {
          const connectBtn = renderConnectButton("head")
          const moreBtn = headMoreItems ? <HeadMore>{headMoreItems}</HeadMore> : null
          if (connectBtn && moreBtn) return <div className="flex items-center gap-2">{moreBtn}{connectBtn}</div>
          return connectBtn ?? moreBtn ?? undefined
        })()}
      />
      <DetailTabs className="-mt-3 -mb-2" value={pane} onValueChange={setTab} label={tr("插件")} tabs={[
        { id: "overview", label: tr("概况") },
        ...(hasPermissions ? [{ id: "permissions" as const, label: tr("权限") }] : []),
      ]} />
      <TabPane active={pane === "permissions"}>
        {hasCapabilities && <Grants p={p} write={write} busy={post.isPending} onRecheck={() => post.mutate({ path: "permissions/probe", done: tr("已检查授权状态") })} />}
        {hasTools && <Section title={tr("工具")} hint={tools.data ? tr("已启用 {0} / {1}", [tools.data.tools.filter((t) => t.enabled).length, tools.data.tools.length]) : undefined}><Tools p={p} write={can("tools:write")} /></Section>}
        {p.mcp && (standaloneManagedTools ? (
          <McpToolsPanel m={p.mcp} editable={p.mcp.installed && can("resources:policy")}
            managedPath={`/api/integrations/${encodeURIComponent(p.id)}/mcp/${encodeURIComponent(p.mcp.resource_id)}`}
            onSaved={() => Promise.all([refresh(), queries.invalidateQueries({ queryKey: ["mcps"] })])} />
        ) : (
          <Section title={managedToolsTitle} hint={p.mcp.installed ? tr("已启用 {0} / {1}", [p.mcp.enabled_count, p.mcp.tools.length]) : undefined}>
            <McpToolsPanel m={p.mcp} editable={p.mcp.installed && can("resources:policy")}
              managedPath={`/api/integrations/${encodeURIComponent(p.id)}/mcp/${encodeURIComponent(p.mcp.resource_id)}`}
              onSaved={() => Promise.all([refresh(), queries.invalidateQueries({ queryKey: ["mcps"] })])} />
          </Section>
        ))}
      </TabPane>
      <TabPane active={pane === "overview"}><DetailGrid className="gap-x-12 gap-y-8" contentClassName="gap-8" aside={
        <Facts>
          <Prop label={tr("开发者")}>{["slack", "feishu", "lark", "whatsapp"].includes(p.id)
            ? <Meta className="flex-nowrap whitespace-nowrap text-sm text-foreground"><span>Stevin</span><span className="text-muted-foreground">{tr("内置集成")}</span></Meta>
            : "Stevin"}</Prop>
          {kindOf(p) && <Prop label={tr("类型")}>{kindOf(p)}</Prop>}
          <Prop label={tr("授权")}>{installApp ? tr("工作区应用安装") : authorization.label}</Prop>
          {hasTools && tools.data && <Prop label={tr("工具")}><button type="button" className={cn("rounded-sm text-left text-sm outline-none focus-visible:outline-1 focus-visible:outline-info-border", TEXT_LINK)} onClick={() => setTab("permissions")}>{tr("已启用 {0} / {1}", [tools.data.tools.filter((t) => t.enabled).length, tools.data.tools.length])}</button></Prop>}
          {!hasTools && p.mcp?.installed && <Prop label={tr("工具")}><button type="button" className={cn("rounded-sm text-left text-sm outline-none focus-visible:outline-1 focus-visible:outline-info-border", TEXT_LINK)} onClick={() => setTab("permissions")}>{tr("已启用 {0} / {1}", [p.mcp.enabled_count, p.mcp.tools.length])}</button></Prop>}
        </Facts>
      }>
        <PluginDescription id={p.id} description={p.description} />
        {p.mcp?.installed && (() => {
          const ms = mcpState(p.mcp.status, p.mcp.connected, mcpExpired(p.mcp))
          if (ms.tone === "ok" || expired) return null
          const panelTone = ms.tone === "bad" ? "bad" : ms.tone === "warn" ? "warn" : "info"
          return (
            <InfoPanel tone={panelTone} title={ms.label}
              body={p.mcp.detail || tr("已启用 {0} / {1}", [p.mcp.enabled_count, p.mcp.tools.length])}
              actions={<Button size="sm" variant="outline" onClick={() => setTab("permissions")}>
                {tr("管理工具")}
              </Button>} />
          )
        })()}
        {installApp && p.connected && <ConnectionInfo name={p.info.account || p.title} status={s} note={connectionNote} hasRows
          actions={<>{renderConnectButton("connection")}{headMoreItems && <HeadMore>{headMoreItems}</HeadMore>}</>}>
          {p.id === "github" && <PanelRow className={cn(CONNECTION_ROW, "items-start")}>
            <span className="text-muted-foreground">{tr("安装主体")}</span>
            <span className="min-w-0">{p.info.account_type === "User" ? tr("GitHub 账号") : tr("GitHub 组织")}</span>
          </PanelRow>}
          {p.id === "github" && <PanelRow className={cn(CONNECTION_ROW, "items-start")}>
            <span className="text-muted-foreground">{tr("授权方式")}</span>
            <span className="min-w-0">{p.info.account_type === "User"
              ? tr("由 GitHub 账号所有者在安装时授权，日常使用不需要绑定个人 GitHub 账号。")
              : tr("由 GitHub 组织所有者在安装时授权，日常使用不需要绑定个人 GitHub 账号。")}</span>
          </PanelRow>}
          {p.mcp?.installed && p.mcp.tools.length > 0 && <PanelRow className={cn(CONNECTION_ROW, "items-start")}>
            <span className="text-muted-foreground">{tr("工具")}</span>
            <div className="flex min-w-0 flex-col items-start gap-1">
              <MeasuredClamp clampClassName="line-clamp-2" after={(truncated) => truncated && <button type="button" className={cn("rounded-sm text-left text-sm outline-none focus-visible:outline-1 focus-visible:outline-info-border", TEXT_LINK)} onClick={() => setTab("permissions")}>{tr("显示全部 {0} 个", [p.mcp!.tools.length])}</button>}>
                {p.mcp.tools.map((tool) => tool.label).join(LIST_SEPARATOR)}
              </MeasuredClamp>
            </div>
          </PanelRow>}
          {Object.entries(p.info).filter(([key, value]) => !!value && key !== "account" && key !== "account_type").map(([key, value]) => (
            <PanelRow key={key} className={cn(CONNECTION_ROW, "items-start")}>
              <span className="text-muted-foreground">{INFO_LABEL[key] ?? key}</span>
              {key === "installation_id"
                ? <div className="flex min-w-0 items-center gap-2">
                    <span className="min-w-0 flex-1 break-all tabular-nums">{value}</span>
                    <Button variant="ghost" size="icon-xs" className="shrink-0 -my-[2px]" aria-label={tr("复制")} onClick={async () => {
                      try { await navigator.clipboard.writeText(value); toast.success(tr("已复制")) } catch { toast.error(tr("复制失败，请重试")) }
                    }}><Copy /></Button>
                  </div>
                : <span className="min-w-0 break-all">{key === "installed_by" ? personName(value) : INFO_VALUE[key]?.[value] ?? value}</span>}
            </PanelRow>
          ))}
        </ConnectionInfo>}
        {slack && !p.connected && ((slackNotice && !lostAccess) || pending || (!write && !p.blocked_by)) && (
          <Section title={tr("连接状态")}>
            <div className="flex flex-col gap-3">
              {slackNotice && !lostAccess && <InfoPanel tone={slackNotice.tone === "bad" ? "bad" : undefined} title={slackNotice.title} body={slackNotice.body}
                actions={slackNotice.uninstall && write ? <Button size="sm" variant="outline" onClick={() => setRemoving("disconnect")}><Trash2 data-icon="inline-start" />{tr("移除")}</Button> : undefined} />}
              {p.session?.state !== "error" && <SessionBanner p={p} section="" onNewLink={write ? () => {
                setSlackResult("")
                connect.mutate({ provider: p, restart: true })
              } : undefined} />}
              {!write && !p.blocked_by && <InfoPanel tone="info" title={connectionPermissionReason} />}
            </div>
          </Section>
        )}
        {!slack && <SessionBanner p={p} busy={connect.isPending} onNewLink={write ? () => {
          connect.mutate({ provider: p, restart: true })
        } : undefined} />}
        {(!p.connected || (repair && write && !!p.form?.length)) && !slack && <ConnectBlock p={p} canConnect={canConnect} write={write} permissionReason={connectionPermissionReason} busy={connect.isPending} onConnect={(body) => {
          connect.mutate({ provider: p, body })
        }} />}
        {slack && p.connected && (p.reauthorize || p.running) && (
          <Section title={tr("连接状态")}>
            <div className="flex flex-col gap-3">
              {p.reauthorize && (
                <InfoPanel stacked tone="warn" title={tr("Slack 授权需要更新")} body={tr("Stevin 的新功能需要更多 Slack 权限，重新连接后即可使用。")}
                  actions={write && <Button size="sm" disabled={connect.isPending} onClick={() => { setSlackResult(""); connect.mutate({ provider: p, restart: true }) }}>
                    {tr("重新连接")}
                  </Button>} />
              )}
              {p.running && !p.reauthorize && (
                <InfoPanel tone="ok"
                  title={tr("Slack 工作区已连接")} body={slackResult === "connected"
                    ? tr("Stevin 已在 Slack 私信你。可以直接私聊它，或在频道中提及它。")
                    : tr("在 Slack 里可以直接私聊 Stevin，或在频道中提及它。")} />
              )}
            </div>
          </Section>
        )}
        {p.connected && p.publish && <PublishBanner p={p} write={write} busy={post.isPending} onPublish={() => post.mutate({ path: "publish" })} />}
        {p.connected && p.sso && <SsoBanner p={p} write={write} busy={post.isPending} onSetup={(confirm) => post.mutate({ path: "sso", body: confirm ? { redirect_confirmed: true } : undefined })} />}
        {p.connected && p.settings_form && <SettingsForm p={p} busy={connect.isPending} write={write} onSave={(body, onSuccess) => connect.mutate({ provider: p, body }, { onSuccess: () => { toast.success(tr("已保存")); onSuccess() } })} />}
        {p.connected && p.default_repo && <DefaultRepo p={p} write={write} />}
        {!installApp && <PluginConnectionInfo p={p} status={s} note={connectionNote} connected={p.connected} tools={canReadTools ? tools.data : undefined} hasCapabilities={hasCapabilities}
          signInRequired={authorization.signInRequired} connectAction={renderConnectButton("connection")} headMoreItems={headMoreItems}
          onPermissions={() => setTab("permissions")} />}
      </DetailGrid></TabPane>
      <RemovalDialog removal={removing ? { p, kind: removing } : null} onClose={() => setRemoving(null)} onConfirm={post.mutate} />
    </div>
  )
}
