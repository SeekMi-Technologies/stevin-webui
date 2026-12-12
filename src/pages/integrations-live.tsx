// The integrations page on core's data: the list polls GET /api/integrations, an integration's
// own page polls GET /api/integrations/{id} (2.5 s, as core's page does) and acts through core's
// connect / disconnect / publish / sso / probe routes. The words for each state are core's own
// (console/locales), carried over.
import { useUrlState } from "@/lib/url-state"
import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { ArrowUpRight, Code, Copy, Eye, Globe, Package, RefreshCw, RotateCw, Search, Trash2, Unplug, X, type LucideIcon } from "lucide-react"
import { toast } from "@/lib/toast"

import { CustomizeAdd } from "@/components/customize-add"
import { LiveCustomMcpDialog, ToolReview } from "@/pages/mcps-live"
import { scrollToAvailableWhenReady } from "@/components/customize"
import { CONNECTION_ROW, ConnectionInfo, DetailGrid, DetailHead, DetailTabs, Facts, HeadMore, InfoPanel, MeasuredClamp, Meta, openDetail, Panel, PanelRow, Prop, Section, TabPane, useListed } from "@/components/detail"
import { byName, ItemCard, ItemGrid, ItemRow, stated, ListSection, IconTip, InlineEmpty, ListIcons, ListSearch, ListSort, ListToolbar, LogoImg, LogoTile, NoMatch, PageEmpty, RowMenu, useListTools } from "@/components/page-table"
import { StatusBadge } from "@/components/status"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator } from "@/components/ui/dropdown-menu"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { brand, cn, ICON_LINK, TEXT_LINK } from "@/lib/utils"
import { lang, tr } from "@/i18n"
import { navigate, urlOf } from "@/lib/router"
import { api, ApiError, errorText } from "@/lib/api"
import { integrationsListQuery } from "@/lib/customize-queries"
import { integrationPollInterval } from "@/lib/polling"
import { authorizationOf, canManageConnection, connectRedirect, stateOf, usesAppInstall, type ConnectSession, type Provider } from "@/lib/integrations"
import { mcpState } from "@/lib/mcps"
import { useSession, warm } from "@/session"
import slackLogo from "@/assets/providers/slack.png"
import { Skeleton } from "@/components/ui/skeleton"
import { LoadError, SectionedListSkeleton } from "@/components/page-table"
import { DetailSkeleton } from "@/components/detail"
import { PluginDescription } from "@/components/plugin-description"

// LiveIntegrationList / LiveIntegration only poll while a connect, publish, or SSO flow is pending.
const LIST_SEPARATOR = lang === "zh" ? "、" : ", "
// Core's catalog describes its integrations in English only; the ones it ships are said here in
// the page's language, anything else as core wrote it.
const ABOUT: Record<string, { title?: string; short?: string; description: string }> = {
  feishu: { title: "飞书", short: "在飞书里和 Stevin 对话、交办工作", description: "连接飞书，在团队平时沟通的地方使用 Stevin。私聊 Stevin 或在群里 @ 它，它会读取对话的上下文并直接回复，帮你更快推进工作。" },
  lark: { short: "在 Lark 里和 Stevin 对话、交办工作", description: "连接 Lark，在团队平时沟通的地方使用 Stevin。私聊 Stevin 或在群里 @ 它，它会读取对话的上下文并直接回复，帮你更快推进工作。同一时间只能连接飞书或 Lark 中的一个。" },
  slack: { title: "Slack", short: "在 Slack 里和 Stevin 对话、交办工作", description: "连接 Slack，在团队平时沟通的地方使用 Stevin。私聊 Stevin 或在频道中提及它，它会读取对话的上下文并直接回复，帮你更快推进工作。" },
  whatsapp: { short: "在 WhatsApp 里和 Stevin 对话", description: "用你们自己的 WhatsApp 号码接入 Stevin。任何人私聊这个号码都能和 Stevin 对话，它会读取对话的上下文并直接回复；不支持群聊。" },
  github: { short: "处理 issue 和 PR，查阅仓库内容", description: "授权仓库后，Stevin 可以在对话和自动化中使用 GitHub。" },
}
const SHORT: Record<string, string> = Object.fromEntries(Object.entries(ABOUT).flatMap(([id, copy]) => copy.short ? [[id, copy.short]] : []))
const LEGACY_ABOUT: Record<string, [string, string]> = {
  code_exec: ["代码执行", "让 Stevin 编写并运行一小段 Python 程序，对已有的数据做计算。"],
  code_packages: ["安装软件包", "程序需要某个库时，让 Stevin 在代码沙箱里安装 Python 软件包。"],
  stevin_tools: ["Stevin 自带工具", "Stevin 自带的工具，不需要连接账号：搜索公开网页、读取网页内容。默认开启；不需要的可以单独关闭，比如你已经接入了自己的搜索。"],
}
const localized = (p: Provider): Provider => {
  const presentation = p.id === "slack" ? { ...p, logo: slackLogo } : p
  const about = ABOUT[p.id]
  if (about) return {
    ...presentation,
    title: lang === "zh" && about.title ? about.title : brand(p.title),
    description: tr(about.description),
  }
  return lang === "zh" && LEGACY_ABOUT[p.id]
    ? { ...presentation, title: LEGACY_ABOUT[p.id][0], description: LEGACY_ABOUT[p.id][1] }
    : { ...presentation, title: brand(p.title), description: brand(p.description) }
}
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
    body: tr("请点击「添加」重新授权。"),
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
const slackPendingSummary = (detail: string | null): string | null => {
  const match = detail?.match(/^(.+) started this Slack authorization at (\d{2}):(\d{2}) UTC\.$/)
  if (!match) return null
  const startedBy = match[1] === "An Owner" ? tr("一位所有者") : match[1]
  const date = new Date()
  date.setUTCHours(Number(match[2]), Number(match[3]), 0, 0)
  const time = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(date)
  return tr("{0} 在 {1} 发起了这次授权。", [startedBy, time])
}
const blockedProviderTitle = (blockedBy: string, providers: Provider[] = []): string => {
  const key = blockedBy.trim().toLowerCase()
  const match = providers.find((p) => [p.id, p.title, localized(p).title].some((name) => name.toLowerCase() === key))
  return match ? localized(match).title : blockedBy
}
const blockedReasonFor = (p: Provider, providers?: Provider[]): string => p.blocked_by
  ? tr("已接入 {0}，{1} 与 {0} 不可同时启用。请先断开 {0} 再添加。", [blockedProviderTitle(p.blocked_by, providers), p.title])
  : ""
const label = (zh: string) => tr(zh)
const yours = (p: Provider) => p.connected || (p.id === "slack" && p.status === "installed") || (!!p.session && p.session.state !== "done")

// Field names core's forms use, and what goes in them.
const FIELD: Record<string, { label: string; placeholder?: string; secret?: boolean }> = {
  app_id: { label: "App ID", placeholder: "cli_…" },
  app_secret: { label: "App Secret", placeholder: tr("来自开发者后台（永不离开服务器）"), secret: true },
  host: { label: tr("Host 地址") },
  public_key: { label: "Public key", placeholder: "pk-lf-…" },
  secret_key: { label: "Secret key", placeholder: tr("sk-lf-…（永不离开服务器）"), secret: true },
  url_allow_hosts: { label: tr("允许抓取的主机"), placeholder: tr("r2.cloudflarestorage.com、github.com，或填 * 表示任意 https 主机") },
  pkg_allow_names: { label: tr("无需审批即可安装的包"), placeholder: tr("pandas、openpyxl、tabulate —— 只写包名；留空则每次安装都需要审批") },
}
const fieldOf = (key: string) => FIELD[key] ?? { label: key, secret: key.includes("secret") }
const INFO_LABEL: Record<string, string> = { workspace: tr("Slack 工作区"), app_id: "App ID", host: "Host", mcp_server_id: "Server ID", public_key: "Public key", phone: tr("号码"), installation_id: tr("安装 ID"), repo_count: tr("仓库数") }
const BUILTIN_ICON: Record<string, LucideIcon> = { code_exec: Code, code_packages: Package, stevin_tools: Globe }
const logoFallback = (p: Provider) => {
  const Icon = BUILTIN_ICON[p.id]
  return Icon ? <Icon /> : p.title.slice(0, 1)
}

function Logo({ p, size }: { p: Provider; size?: "default" | "lg" }) {
  return <LogoTile size={size}><LogoImg src={p.logo} size={size} fallback={logoFallback(p)} /></LogoTile>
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

// What kind of thing a plugin is: a place people talk to Stevin, tools it can call, or something
// built in.
function kindOf(p: Provider): string {
  if (p.id in BUILTIN_ICON) return tr("内置")
  return p.kind === "channel" ? tr("聊天渠道") : p.kind === "toolkit" ? tr("工具") : ""
}
const BUILTIN_SHORT: Record<string, string> = {
  code_exec: "运行 Python 代码处理数据与计算",
  code_packages: "在代码沙箱中安装 Python 软件包",
  stevin_tools: "搜索公开网页与读取网页内容",
}
// The grey line under a plugin's name in a list: its kind and how much it can do.
function metaOf(p: Provider): string {
  if (BUILTIN_SHORT[p.id]) return [tr(BUILTIN_SHORT[p.id]), tr("内置")].join(" · ")
  if (p.id !== "slack" && SHORT[p.id]) return tr(SHORT[p.id])
  return [kindOf(p), !(p.id in BUILTIN_ICON) && p.permissions?.length ? tr("{0} 项能力", [p.permissions.length]) : ""].filter(Boolean).join(" · ")
}

export function LiveIntegrationsPage({ sub }: { sub?: string }) {
  if (sub) return <LiveIntegration id={sub} />
  return <LiveIntegrationList />
}

// One plugin, as its page reads it and as a row under the pointer asks for it ahead.
const integrationQuery = (id: string) => ({ queryKey: ["integrations", "one", id], queryFn: () => api<Provider>(`/api/integrations/${encodeURIComponent(id)}`) })

function LiveIntegrationList() {
  const [customMcp, setCustomMcp] = React.useState(false)
  const { can, me } = useSession()
  const list = useQuery({
    ...integrationsListQuery,
    refetchOnWindowFocus: true,
    refetchInterval: (q) => q.state.error && !q.state.data ? false : integrationPollInterval(q.state.data?.integrations ?? []),
  })
  const connect = useConnect()
  const items = (list.data?.integrations ?? []).map(localized)
  const tools = useListTools(items, (p) => `${p.title} ${p.description} ${p.info?.account ?? ""} ${p.info?.workspace ?? ""}`, byName((p: Provider) => p.title))
  const connected = tools.rows.filter(yours)
  const available = tools.rows.filter((p) => !yours(p))
  const [expanded, setExpanded] = React.useState({ connected: false, available: false })
  useListed("integrations", tools.rows.map((p) => urlOf(`integrations/${p.id}`)))

  if (list.error && !list.data) return (
    <LoadError title={tr("插件加载失败")} error={list.error} retry={() => void list.refetch()} />
  )
  return (
    <div className="flex flex-col gap-4">
      <ListToolbar>
        {(!list.data || connected.length > 0 || available.length > 0 || tools.searching) && (
          <ListIcons>
            <ListSearch value={tools.q} onChange={tools.setQ} label={tr("搜索插件")} />
            <ListSort value={tools.sort} onValueChange={tools.setSort} options={byName((p: Provider) => p.title)} />
          </ListIcons>
        )}
        <CustomizeAdd canAddMcp={can("resources:write")} canAddSkill={can("skills:write")} onAddMcp={() => setCustomMcp(true)} />
      </ListToolbar>
      {!list.data ? <SectionedListSkeleton /> : !connected.length && !available.length && !tools.searching ? (
        <PageEmpty title={tr("连接团队工具")} description={tr("连接飞书、Lark 或 Slack，在聊天中使用 Stevin。")} />
      ) : !connected.length && !available.length ? <NoMatch>{tr("没有与「{0}」匹配的插件", [tools.q.trim()])}</NoMatch> : (
        <div className="flex flex-col gap-6">
          {connected.length > 0 && <ListSection title={tr("已接入")} count={connected.length} action={connected.length > 8 && !tools.searching
            ? <Button variant="ghost" size="sm" onClick={() => setExpanded((v) => ({ ...v, connected: !v.connected }))}>{expanded.connected ? tr("收起") : tr("显示全部 {0} 个", [connected.length])}</Button> : undefined}>
            {connected.slice(0, tools.searching || expanded.connected ? connected.length : 8).map((p) => {
              const s = stateOf(p, label)
              const issue = p.session?.state === "error"
                ? p.id === "slack" ? slackNote(p.session.detail, "")?.title : p.session.detail
                : (p.id === "slack" && p.reauthorize ? tr("Slack 授权需要更新") : undefined) || p.sso?.error || p.publish?.error
              const meta = [p.info?.account || p.info?.workspace, metaOf(p)].filter(Boolean).join(" · ")
              return <ItemRow key={p.id} media={<Logo p={p} />} title={p.title} {...stated(s, meta, issue)}
                onOpen={() => openDetail("integrations", p.id)} onIntent={() => warm(integrationQuery(p.id))}
                menu={<RowMenu items={[{ label: tr("查看详情"), icon: Eye, onSelect: () => openDetail("integrations", p.id) }]} />} />
            })}
          </ListSection>}
          {available.length > 0 && <ListSection id="available" title={tr("可接入")} count={available.length} action={available.length > 8 && !tools.searching
            ? <Button variant="ghost" size="sm" onClick={() => setExpanded((v) => ({ ...v, available: !v.available }))}>{expanded.available ? tr("收起") : tr("显示全部 {0} 个", [available.length])}</Button> : undefined}>
            <ItemGrid>{available.slice(0, tools.searching || expanded.available ? available.length : 8).map((p) => {
              const canAdd = p.connectable && canManageConnection(p, can, me.user.role)
              const installApp = usesAppInstall(p)
              const actionLabel = installApp ? tr("连接 {0} App", [p.title]) : tr("连接 {0}", [p.title])
              const blockedTitle = p.blocked_by ? blockedProviderTitle(p.blocked_by, items) : ""
              const disabledReason = p.blocked_by ? blockedReasonFor(p, items) : undefined
              const cardMeta = [
                BUILTIN_SHORT[p.id] ? tr("内置") : (p.id !== "slack" && SHORT[p.id]) ? "" : metaOf(p),
                blockedTitle ? tr("与{0}互斥", [blockedTitle]) : "",
              ].filter(Boolean).join(" · ") || undefined
              return <ItemCard key={p.id}
                media={<span className={cn(p.blocked_by && "opacity-60")}><Logo p={p} /></span>}
                title={p.title}
                desc={BUILTIN_SHORT[p.id] ? tr(BUILTIN_SHORT[p.id]) : SHORT[p.id] ? tr(SHORT[p.id]) : p.description}
                meta={cardMeta}
                onOpen={() => openDetail("integrations", p.id)} onIntent={() => warm(integrationQuery(p.id))}
                action={canAdd ? { label: actionLabel, pending: installApp && connect.isPending && connect.variables.provider.id === p.id,
                  onClick: p.blocked_by ? () => {} : installApp
                    ? () => connect.mutate({ provider: p, restart: p.session?.state === "pending" })
                    : () => openDetail("integrations", p.id), disabledReason } : undefined} />
            })}</ItemGrid>
          </ListSection>}
        </div>
      )}
      <LiveCustomMcpDialog open={customMcp} onOpenChange={setCustomMcp} navigateOnSuccess={false} onBrowseAvailable={() => { navigate("mcps"); scrollToAvailableWhenReady() }} />
    </div>
  )
}

function LiveIntegration({ id }: { id: string }) {
  const { can, me } = useSession()
  const queries = useQueryClient()
  const [slackResult, setSlackResult] = useUrlState("slack_install", "")
  const query = useQuery({
    ...integrationQuery(id),
    refetchOnWindowFocus: true,
    refetchInterval: (q) => q.state.error && !q.state.data ? false : integrationPollInterval([q.state.data]),
  })
  const blockerList = useQuery({ ...integrationsListQuery, enabled: !!query.data?.blocked_by, staleTime: 60_000 })
  const write = canManageConnection({ id, private_connect: query.data?.private_connect }, can, me.user.role)
  const connect = useConnect()
  const refresh = () => queries.invalidateQueries({ queryKey: ["integrations"] })
  const post = useMutation({
    mutationFn: ({ path, body }: { path: string; body?: unknown; done?: string }) => api(`/api/${id}/${path}`, { method: "POST", body }),
    onSuccess: (_, { done }) => { if (done) toast.success(done) },
    onError: (e) => toast.error(errorText(e, { preferDetail: true })),
    onSettled: refresh,
  })
  const [disconnecting, setDisconnecting] = React.useState(false)
  const [forgetting, setForgetting] = React.useState(false)
  const [tab, setTab] = React.useState<"overview" | "permissions">("overview")
  const hasToolSurface = !query.data?.mcp && (!!query.data?.has_tool_catalog || !!query.data?.tool_choice)
  const canReadTools = hasToolSurface && can("tools:read")
  const tools = useQuery({ queryKey: ["integrations", "tools", id], queryFn: () => api<ToolSurface>(`/api/${id}/tools`), staleTime: 60_000, enabled: canReadTools, retry: query.data?.connected ? undefined : false })
  const hasTools = !!query.data?.connected && canReadTools
  // Core's page probes the live granted scopes once on load; the poll then reads what it stored.
  const probed = React.useRef(false)
  const p = query.data && localized(query.data)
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
  const canConnect = write && p.connectable && !p.blocked_by && !uninstallRequired
  const pending = p.session?.state === "pending" || p.session?.state === "starting" || p.session?.state === "committing"
  const blockedReason = blockedReasonFor(p, blockerList.data?.integrations)
  const connectionPermissionReason = p.private_connect === true
    ? tr("需要插件管理和安装权限。")
    : slack
    ? tr("只有所有者可以把 Stevin 添加到 Slack。")
    : tr("只有有插件管理权限的人才能连接。")
  const headConnect = !p.connected && p.connectable && !p.blocked_by && !uninstallRequired
  const headBlocked = !p.connected && ((!write && p.connectable) || (write && (!!p.blocked_by || uninstallRequired)))
  const blockedTip = !write ? connectionPermissionReason : uninstallRequired ? tr("请先卸载 Slack 应用，再重新添加。") : blockedReason
  const scrollToConnect = () => {
    const section = document.getElementById("connect")
    section?.scrollIntoView({ behavior: "smooth", block: "center" })
    requestAnimationFrame(() => section?.querySelector<HTMLElement>("input:not(:disabled), button:not(:disabled)")?.focus())
  }
  const startConnect = () => {
    if (slack) setSlackResult("")
    connect.mutate({ provider: p, restart: installApp && pending })
  }
  const connecting = connect.isPending || (!installApp && pending)
  const runConnectAction = p.form?.length || p.link_mode === "copy" ? scrollToConnect : startConnect
  const renderConnectButton = (location: "head" | "connection") => {
    const inCard = location === "connection"
    const variant = inCard ? "secondary" : "default"
    const buttonLabel = installApp ? appActionLabel : inCard ? tr("连接") : tr("添加")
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
  const slackInstalled = slack && !p.connected && p.status === "installed"
  const managePermissionLabel = p.private_connect === true ? connectionPermissionReason : slack
    ? tr("仅所有者可操作")
    : tr("需要插件管理权限")
  const canShowDisconnect = p.connectable && (p.connected || slackInstalled) && p.disconnectable !== false
  const canForget = p.can_forget_installation === true && write
  const headMoreItems = canShowDisconnect || canForget ? <>
    {canShowDisconnect && <>
      {!write && <DropdownMenuLabel className="font-normal">{managePermissionLabel}</DropdownMenuLabel>}
      {p.connected && !p.form && <><DropdownMenuItem disabled={!write} onSelect={() => { if (slack) setSlackResult(""); connect.mutate({ provider: p, restart: true }) }}><RefreshCw />{slack ? tr("重新授权 Slack") : tr("重新连接")}</DropdownMenuItem><DropdownMenuSeparator /></>}
      <DropdownMenuItem variant="destructive" disabled={!write} onSelect={() => setDisconnecting(true)}><Unplug />{slack ? tr("卸载 Slack 应用") : tr("断开连接")}</DropdownMenuItem>
    </>}
    {canForget && <>
      {canShowDisconnect && <DropdownMenuSeparator />}
      <DropdownMenuItem variant="destructive" disabled={post.isPending} onSelect={() => setForgetting(true)}><Trash2 />{tr("忘记安装")}</DropdownMenuItem>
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
        media={<LogoImg src={p.logo} size="lg" fallback={logoFallback(p)} />}
        title={p.title}
        // Who it is from, then its kind, under the name. Every
        // plugin ships with Stevin; what a workspace adds itself is an MCP.
        meta={<><span>{tr("Stevin 官方")}</span><span>{SHORT[p.id] ? tr(SHORT[p.id]) : kindOf(p)}</span></>}
        status={s.tone === "idle" && (headConnect || headBlocked) ? undefined : { tone: s.tone, label: s.label }}
        actions={(() => {
          const connectBtn = renderConnectButton("head")
          const moreBtn = headMoreItems ? <HeadMore>{headMoreItems}</HeadMore> : null
          if (connectBtn && moreBtn) return <div className="flex items-center gap-2">{connectBtn}{moreBtn}</div>
          return connectBtn ?? moreBtn ?? undefined
        })()}
      />
      <DetailTabs className="-mt-3 -mb-2" value={pane} onValueChange={setTab} label={tr("插件")} tabs={[
        { id: "overview", label: tr("概况") },
        ...(hasPermissions ? [{ id: "permissions" as const, label: tr("权限") }] : []),
      ]} />
      <TabPane active={pane === "permissions"}>
        {hasCapabilities && <Grants p={p} write={write} busy={post.isPending} onRecheck={() => post.mutate({ path: "permissions/probe", done: tr("已按管理后台重新检测") })} />}
        {hasTools && <Section title={tr("工具")} hint={tools.data ? tr("已启用 {0} / {1}", [tools.data.tools.filter((t) => t.enabled).length, tools.data.tools.length]) : undefined}><Tools p={p} write={can("tools:write")} /></Section>}
        {p.mcp && (standaloneManagedTools ? (
          <ToolReview m={p.mcp} editable={p.mcp.installed && can("resources:policy")}
            managedReviewPath={`/api/integrations/${encodeURIComponent(p.id)}/mcp/${encodeURIComponent(p.mcp.resource_id)}/tools`}
            onSaved={() => Promise.all([refresh(), queries.invalidateQueries({ queryKey: ["mcps"] })])} />
        ) : (
          <Section title={managedToolsTitle} hint={p.mcp.installed ? tr("已启用 {0} / {1}", [p.mcp.enabled_count, p.mcp.tools.length]) : undefined}>
            <ToolReview m={p.mcp} editable={p.mcp.installed && can("resources:policy")}
              managedReviewPath={`/api/integrations/${encodeURIComponent(p.id)}/mcp/${encodeURIComponent(p.mcp.resource_id)}/tools`}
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
          const ms = mcpState(p.mcp.status, p.mcp.connected)
          const pendingReviewCount = Math.max(0, p.mcp.tools.length - p.mcp.reviewed_count)
          if (ms.tone === "ok" && pendingReviewCount === 0) return null
          const panelTone = ms.tone === "bad" ? "bad" : ms.tone === "warn" || pendingReviewCount > 0 ? "warn" : "info"
          const panelTitle = ms.tone === "bad"
            ? ms.label
            : pendingReviewCount > 0
              ? tr("有 {0} 个工具待审核", [pendingReviewCount])
              : ms.label
          const panelBody = ms.tone === "bad"
            ? (p.mcp.detail || tr("已审核 {0} / {1}；已启用 {2}", [p.mcp.reviewed_count, p.mcp.tools.length, p.mcp.enabled_count]))
            : pendingReviewCount > 0
              ? tr("已审核 {0} / {1}；已启用 {2}", [p.mcp.reviewed_count, p.mcp.tools.length, p.mcp.enabled_count])
              : (p.mcp.detail || tr("已审核 {0} / {1}；已启用 {2}", [p.mcp.reviewed_count, p.mcp.tools.length, p.mcp.enabled_count]))
          return (
            <InfoPanel tone={panelTone} title={panelTitle}
              body={panelBody}
              actions={<Button size="sm" variant="outline" onClick={() => setTab("permissions")}>
                {pendingReviewCount > 0 ? tr("去审核工具") : tr("管理工具")}
              </Button>} />
          )
        })()}
        {installApp && p.connected && <ConnectionInfo name={p.info.account || p.title} status={s} actions={headMoreItems ? <HeadMore>{headMoreItems}</HeadMore> : undefined} hasRows>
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
                : <span className="min-w-0 break-all">{value}</span>}
            </PanelRow>
          ))}
        </ConnectionInfo>}
        {slack && !p.connected && (slackNotice || pending || (!write && !p.blocked_by)) && (
          <Section title={tr("连接状态")}>
            <div className="flex flex-col gap-3">
              {slackNotice && <InfoPanel tone={slackNotice.tone === "bad" ? "bad" : undefined} title={slackNotice.title} body={slackNotice.body}
                actions={slackNotice.uninstall && write ? <Button size="sm" variant="outline" onClick={() => setDisconnecting(true)}><Unplug data-icon="inline-start" />{tr("卸载 Slack 应用")}</Button> : undefined} />}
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
        {!p.connected && !slack && <ConnectBlock p={p} blockedProviders={blockerList.data?.integrations} canConnect={canConnect} write={write} permissionReason={connectionPermissionReason} busy={connect.isPending} onConnect={(body) => {
          connect.mutate({ provider: p, body })
        }} />}
        {slack && p.connected && (p.reauthorize || p.running) && (
          <Section title={tr("连接状态")}>
            <div className="flex flex-col gap-3">
              {p.reauthorize && (
                <InfoPanel tone="warn" title={tr("Slack 授权需要更新")} body={tr("Stevin 需要的 Slack 权限有变化。重新授权后新功能才会生效，不需要卸载。")}
                  actions={write && <Button size="sm" variant="outline" disabled={connect.isPending} onClick={() => { setSlackResult(""); connect.mutate({ provider: p, restart: true }) }}>
                    <RefreshCw data-icon="inline-start" />{tr("重新授权 Slack")}
                  </Button>} />
              )}
              {p.running && (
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
        {!installApp && <PluginConnectionInfo p={p} status={s} connected={p.connected} tools={canReadTools ? tools.data : undefined} hasCapabilities={hasCapabilities}
          signInRequired={authorization.signInRequired} connectAction={renderConnectButton("connection")} headMoreItems={headMoreItems}
          onPermissions={() => setTab("permissions")} />}
      </DetailGrid></TabPane>
      <AlertDialog open={disconnecting} onOpenChange={setDisconnecting}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{slack ? tr("从 Slack 卸载 Stevin？") : tr("断开 {0}？", [p.title])}</AlertDialogTitle>
            <AlertDialogDescription>{slack
              ? tr("会从 Slack 工作区卸载 Stevin 应用、撤销它的 token，并解除 Slack 工作区和当前 Stevin 工作区的绑定；之后可以重新添加任意工作区。已关联的 Slack 账号会保留。")
              : installApp
                ? tr("断开后，Stevin 将停止使用此安装。要卸载应用，请前往应用提供方。")
                : tr("断开后 Stevin 不再能用它，依赖它的自动化会失败。凭据保留在服务器上，重新连接时可以直接用。")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tr("取消")}</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => post.mutate({ path: "disconnect", done: slack ? tr("已卸载 Slack 应用") : tr("已断开 {0}", [p.title]) })}>{slack ? tr("卸载") : tr("断开连接")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={forgetting} onOpenChange={setForgetting}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tr("忘记 {0} 的安装？", [p.title])}</AlertDialogTitle>
            <AlertDialogDescription>{tr("只清除当前工作区的安装关联，不会卸载外部应用。")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tr("取消")}</AlertDialogCancel>
            <AlertDialogAction variant="destructive" disabled={!canForget || post.isPending}
              onClick={() => post.mutate({ path: "forget-installation", done: tr("已忘记安装") })}>{tr("忘记安装")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

// What the in-flight connect has to say: waiting on you (with the link, or for Lark the link to
// copy and its QR), fetching the link, or failed.
function SessionBanner({ p, onNewLink, busy = false, section = tr("连接状态") }: { p: Provider; onNewLink?: () => void; busy?: boolean; section?: string }) {
  const s = p.session
  const heading = section || undefined
  if (!s || (p.connected && p.private_connect !== true)) return null
  if (s.state === "committing") return <InfoPanel section={heading} title={tr("正在验证 Slack 安装…")} />
  if (s.state === "starting") return <InfoPanel section={heading} title={tr("正在获取验证链接…")} />
  if (s.state === "error") return p.id === "slack" ? null : <InfoPanel section={heading} tone="bad" title={tr("连接失败")} body={s.detail} />
  if (p.private_connect === true && p.id !== "slack" && s.state === "pending") {
    return <InfoPanel section={heading} title={tr("等待你在应用中确认")} body={s.detail}
      actions={onNewLink && <Button size="sm" variant="outline" disabled={busy} onClick={onNewLink}><RefreshCw data-icon="inline-start" />{tr("重新生成链接")}</Button>} />
  }
  if (s.state !== "pending" || (!s.url && p.id !== "slack")) return null
  const copy = p.link_mode === "copy"
  const summary = p.id === "slack" ? slackPendingSummary(s.detail) : null
  const body = copy ? tr("把链接复制到地址栏打开，或用 Lark 扫码，确认一次；这里会自动更新。")
    : p.id === "slack" ? <>{summary && <span className="block">{summary}</span>}{tr("若授权流程无响应，可重新发起；任意工作区所有者均可接管，旧链接将自动失效。")}</>
    : tr("请在对应应用中确认；这里会自动更新。")
  const children = copy && <>
    <Input readOnly value={s.url ?? ""} onFocus={(e) => e.currentTarget.select()} className="w-full font-mono text-xs" aria-label={tr("验证链接")} />
    <img src={`/api/${p.id}/qr?u=${encodeURIComponent(s.url ?? "")}`} alt={tr("验证链接二维码")} width={168} height={168} className="rounded-lg border bg-white" />
  </>
  const actions = copy ? <>
    <Button size="sm" variant="outline" onClick={async () => { try { await navigator.clipboard.writeText(s.url!); toast.success(tr("已复制")) } catch { toast.error(tr("复制失败，请重试")) } }}><Copy data-icon="inline-start" />{tr("复制链接")}</Button>
    {onNewLink && <Button size="sm" variant="outline" onClick={onNewLink}><RefreshCw data-icon="inline-start" />{tr("重新生成链接")}</Button>}
  </> : p.id === "slack" ? onNewLink && (
    <Button size="sm" variant="outline" onClick={onNewLink}>
      <RefreshCw data-icon="inline-start" />{tr("重新开始 Slack 授权")}
    </Button>
  ) : s.url && <a className={ICON_LINK} href={s.url} target="_blank" rel="noopener">{tr("打开验证链接")}<ArrowUpRight /></a>
  return (
    <InfoPanel section={heading}
      title={p.id === "slack" ? tr("等待在 Slack 中确认") : tr("等待你在应用中确认")} body={body}
      actions={actions}>{children}</InfoPanel>
  )
}

function ConnectBlock({ p, blockedProviders, canConnect, write, permissionReason, busy, onConnect }: {
  p: Provider
  blockedProviders?: Provider[]
  canConnect: boolean
  write: boolean
  permissionReason: string
  busy: boolean
  onConnect: (body?: Record<string, string>) => void
}) {
  const [values, setValues] = React.useState<Record<string, string>>(() => ({ ...(p.form_defaults ?? {}) }))
  const [missing, setMissing] = React.useState(false)
  const pending = p.session?.state === "pending" || p.session?.state === "starting" || p.session?.state === "committing"
  const blockedReason = blockedReasonFor(p, blockedProviders)
  const showConnectContent = canConnect && (p.form?.length || p.link_mode === "copy")
  const showBlockedReason = !!p.blocked_by && write
  const showPermission = !write
  if (!showConnectContent && !showBlockedReason && !showPermission) return null
  const form = p.form?.length ? (
    <form className="flex max-w-md flex-col gap-4" onSubmit={(e) => {
      e.preventDefault()
      const body = Object.fromEntries(p.form!.map((k) => [k, (values[k] ?? "").trim()]))
      if (Object.values(body).some((v) => !v)) { setMissing(true); return }
      onConnect(body)
    }}>
      <FieldGroup>
        {p.form.map((k) => {
          const f = fieldOf(k)
          return <Field key={k}>
            <FieldLabel htmlFor={`f-${k}`}>{f.label}</FieldLabel>
            <Input id={`f-${k}`} type={f.secret ? "password" : "text"} autoComplete={f.secret ? "new-password" : "off"} placeholder={f.placeholder} value={values[k] ?? ""} onChange={(e) => { setMissing(false); setValues((v) => ({ ...v, [k]: e.target.value })) }} />
          </Field>
        })}
        {missing && <p className="text-sm text-destructive">{tr("请填写所有字段。")}</p>}
        <FieldDescription>{tr("只保存在服务器上，永远不会回传到浏览器。")}</FieldDescription>
      </FieldGroup>
      <Button type="submit" className="w-fit" disabled={busy}>{busy ? tr("连接中…") : tr("连接")}</Button>
    </form>
  ) : null
  return (
    <div id="connect">
      <Section title={tr("连接 {0}", [p.title])}>
        <div className="flex flex-col gap-4">
          {showBlockedReason && <p className="text-sm text-muted-foreground">{blockedReason}</p>}
          {!write && <p className="text-sm text-muted-foreground">{permissionReason}</p>}
          {canConnect && (p.link_mode === "copy" ? <>
            {/* Lark: one-step creation whose link is copied or scanned; the paste form folds
                underneath for an app that already exists. */}
            <div className="flex flex-col gap-2">
              <p className="text-sm font-medium">{tr("一步创建应用")}</p>
              <p className="text-xs text-muted-foreground">{tr("这里会出现一个一次性的验证链接：复制到浏览器地址栏打开（或用手机 Lark 扫码），用 Lark 账号登录并确认一次。每个链接只能打开一次。")}</p>
              <Button className="w-fit" disabled={busy || pending} onClick={() => onConnect()}>{busy ? tr("连接中…") : tr("为我创建 Lark 应用")}</Button>
            </div>
            {form && <Collapsible>
              <CollapsibleTrigger asChild><Button variant="link" className="w-fit px-0">{tr("已经有应用？填写 App ID 和 Secret")}</Button></CollapsibleTrigger>
              <CollapsibleContent className="pt-2">
                {p.app_link_url && <p className="mb-3 text-xs text-muted-foreground">{tr("还没有 Lark 应用？")} <a className={cn(ICON_LINK, "align-bottom text-xs")} href={p.app_link_url} target="_blank" rel="noopener">{tr("创建 Lark 应用")}<ArrowUpRight /></a></p>}
                {form}
              </CollapsibleContent>
            </Collapsible>}
          </> : form ? <>
            {p.app_link_url && <p className="text-xs text-muted-foreground">{tr("还没有 Lark 应用？")} <a className={cn(ICON_LINK, "align-bottom text-xs")} href={p.app_link_url} target="_blank" rel="noopener">{tr("创建 Lark 应用")}<ArrowUpRight /></a></p>}
            {form}
          </> : null)}
        </div>
      </Section>
    </div>
  )
}

function PluginConnectionInfo({ p, status, connected, tools, hasCapabilities, signInRequired, connectAction, headMoreItems, onPermissions }: {
  p: Provider
  status: ReturnType<typeof stateOf>
  connected: boolean
  tools?: ToolSurface
  hasCapabilities: boolean
  signInRequired: boolean
  connectAction: React.ReactNode
  headMoreItems: React.ReactNode
  onPermissions: () => void
}) {
  const copyable = new Set(["app_id", "mcp_server_id", "public_key"])
  const rows: { key: string; label: string; value: React.ReactNode; copyValue?: string }[] =
    Object.entries(p.info).filter(([, value]) => !!value).map(([key, value]) => ({
      key,
      label: INFO_LABEL[key] ?? key,
      value,
      copyValue: copyable.has(key) ? value : undefined,
    }))
  const permissions = p.permissions ?? []
  const granted = permissions.filter((permission) => permission.state === "granted").length
  if (tools?.tools.length) rows.push({
    key: "tools",
    label: tr("工具"),
    value: <div className="flex min-w-0 flex-col items-start gap-1">
      <MeasuredClamp clampClassName="line-clamp-2" after={(truncated) => connected && truncated && <button type="button" className={cn("rounded-sm text-left text-sm outline-none focus-visible:outline-1 focus-visible:outline-info-border", TEXT_LINK)} onClick={onPermissions}>{tr("显示全部 {0} 个", [tools.tools.length])}</button>}>
        {tools.tools.map((tool) => toolName(p, tool.slug)).join(LIST_SEPARATOR)}
      </MeasuredClamp>
    </div>,
  })
  const showCapabilities = connected ? hasCapabilities : permissions.length > 0
  if (showCapabilities) rows.push({
    key: "capabilities",
    label: tr("能力"),
    value: connected
      ? <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span>{tr("已授权 {0} / {1} 项", [granted, permissions.length])}</span>
          <button type="button" className={cn("rounded-sm text-sm outline-none focus-visible:outline-1 focus-visible:outline-info-border", TEXT_LINK)} onClick={onPermissions}>{tr("查看")}</button>
        </span>
      : <span>{permissions.map((permission) => capability(permission)[0]).join(LIST_SEPARATOR)}</span>,
  })
  rows.push({
    key: "login",
    label: tr("登录|连接信息"),
    value: tr(signInRequired ? "需要|登录" : "不需要|登录"),
  })
  const hasRows = rows.length > 0
  const moreBtn = headMoreItems ? <HeadMore>{headMoreItems}</HeadMore> : null
  const actions = connected
    ? moreBtn
    : connectAction && moreBtn
      ? <div className="flex items-center gap-1.5">{connectAction}{moreBtn}</div>
      : connectAction ?? moreBtn
  return (
    <ConnectionInfo name={p.title} status={status} actions={actions} hasRows={hasRows}>
      {rows.map((row) => <PanelRow key={row.key} className={cn(CONNECTION_ROW, "items-start")}>
        <span className="text-muted-foreground">{row.label}</span>
        {row.copyValue !== undefined
          ? <div className="flex min-w-0 items-center gap-2">
              <span className="min-w-0 flex-1 break-all">{row.value}</span>
              <Button variant="ghost" size="icon-xs" className="shrink-0 -my-[2px]" aria-label={tr("复制")} onClick={async () => {
                try { await navigator.clipboard.writeText(row.copyValue!); toast.success(tr("已复制")) } catch { toast.error(tr("复制失败，请重试")) }
              }}><Copy /></Button>
            </div>
          : typeof row.value === "string" ? <span className="min-w-0 break-all">{row.value}</span> : row.value}
      </PanelRow>)}
    </ConnectionInfo>
  )
}

const PUBLISH: Record<string, { title: string; body: (v: string, step: string) => string }> = {
  unpublished: { title: tr("目前仅你可见"), body: () => tr("应用已携全部所需权限创建完成，但新建的飞书应用默认仅创建者可见。发布后，工作区内的所有成员均可搜索并与机器人对话。") },
  review_pending: { title: tr("已提交，等待管理员审核"), body: (v) => tr("版本 {0} 正在等待飞书管理员审核通过，在此之前只有你能使用机器人。请在开放平台审核通过后点击「重新检查」。", [v]) },
  unverified: { title: tr("发布结果未确认"), body: (v) => tr("版本 {0} 已提交，但飞书未确认它已上线。请重新检查，或到开放平台完成发布。", [v]) },
  failed: { title: tr("发布失败"), body: (_, step) => tr("飞书拒绝了「{0}」这一步。可以重试，或到开放平台把可用范围设为全部成员并发布一个版本。", [step]) },
  live: { title: tr("已对全部成员开放"), body: (v) => tr("版本 {0} 已上线，工作区内的所有成员均可搜索并与机器人对话。", [v]) },
}

function PublishBanner({ p, write, busy, onPublish }: { p: Provider; write: boolean; busy: boolean; onPublish: () => void }) {
  const pub = p.publish!
  const copy = PUBLISH[pub.state] ?? PUBLISH.unpublished
  const live = pub.state === "live"
  const actions = write && !live && <>
    <Button size="sm" variant="outline" disabled={busy} onClick={onPublish}>{busy ? tr("发布中…") : pub.state === "review_pending" || pub.state === "unverified" ? tr("重新检查") : pub.state === "failed" ? tr("重试") : tr("发布给全部成员")}</Button>
    {pub.state !== "unpublished" && <a className={ICON_LINK} href={pub.console_url} target="_blank" rel="noopener">{tr("打开开放平台")}<ArrowUpRight data-icon="inline-end" /></a>}
  </>
  const body = copy.body(pub.version ?? "", pub.error ?? "")
  return <InfoPanel section={tr("发布")} tone={live ? "ok" : pub.state === "unpublished" ? "info" : pub.state === "failed" ? "bad" : "warn"} title={copy.title} body={body} actions={actions} />
}

function SsoBanner({ p, write, busy, onSetup }: { p: Provider; write: boolean; busy: boolean; onSetup: (confirm: boolean) => void }) {
  const sso = p.sso!
  const brand = sso.brand === "lark" ? "Lark" : tr("飞书")
  const COPY: Record<string, [string, string]> = {
    ready: [tr("已开通「用 {0} 登录」", [brand]), tr("工作区内的所有成员均可使用 {0} 账号登录控制台，首次登录将自动创建账号。", [brand])],
    setup: [tr("「用 {0} 登录」尚未开通", [brand]), tr("该应用在登录功能上线前接入。开通后，控制台将自动配置登录回调地址并绑定当前企业。若应用创建早于登录权限上线，需由管理员先授予相关权限。")],
    pending: [tr("「用 {0} 登录」尚未就绪", [brand]), tr("配置登录在「{0}」这一步失败。早于登录权限创建的应用需要管理员先授予这些权限：点「授予登录权限」，管理员批准后再重试。", [sso.error ?? ""])],
    manual: [tr("「用 {0} 登录」还差一步", [brand]), tr("已绑定所属企业。Lark 暂不支持自动配置登录回调，请前往开放平台「安全设置」添加下方重定向 URL，完成后返回确认，登录页即会显示对应入口。")],
  }
  const [title, body] = COPY[sso.state] ?? COPY.setup
  const ready = sso.state === "ready"
  const redirect = (sso.manual_redirect || sso.state === "manual") && <code className="rounded bg-panel px-2 py-1 text-xs [overflow-wrap:anywhere]">{sso.redirect_url}</code>
  const actions = write && !ready && <>
    <Button size="sm" variant="outline" disabled={busy} onClick={() => onSetup(sso.state === "manual")}>{busy ? tr("检查中…") : sso.state === "manual" ? tr("我已添加重定向 URL") : sso.state === "setup" ? tr("开通登录") : tr("重试")}</Button>
    {sso.grant_url && <a className={ICON_LINK} href={sso.grant_url} target="_blank" rel="noopener">{tr("授予登录权限")}<ArrowUpRight data-icon="inline-end" /></a>}
    <a className={ICON_LINK} href={sso.console_url} target="_blank" rel="noopener">{tr("打开开放平台")}<ArrowUpRight data-icon="inline-end" /></a>
  </>
  const copyRedirect = redirect && <Button size="sm" variant="outline" onClick={async () => { try { await navigator.clipboard.writeText(sso.redirect_url); toast.success(tr("已复制")) } catch { toast.error(tr("复制失败，请重试")) } }}><Copy data-icon="inline-start" />{tr("复制")}</Button>
  const panelActions = (copyRedirect || actions) && <>{copyRedirect}{actions}</>
  return (
    <InfoPanel section={tr("登录")} tone={ready ? "ok" : sso.state === "pending" ? "bad" : "info"} title={title} body={body} actions={panelActions}>
      {redirect}
    </InfoPanel>
  )
}

// Core names a channel's capabilities in English only; its own Chinese for the ones it ships.
const CAPABILITY: Record<string, [string, string]> = {
  roster_sync: ["识别团队成员", "说出名字就知道是谁：“这个交给小王”不用输 ID，“这个群里都有谁”也能直接问。"],
  message_read: ["回顾未读消息", "问一句你离开期间群里聊了什么，直接拿到速览，不用自己往上翻。"],
  slash_panel: ["命令菜单", "在对话里输入 /，直接选一个对话命令（/new、/compact、/context、/undo），不用记。"],
  calendar_read: ["管理日程", "查看日程、创建会议、寻找共同空闲时间、预订会议室。"],
  tasks: ["创建并跟进任务", "创建待办、指派给谁、催办、标记完成，全部以 Stevin 自己的身份执行，不需要任何人再授权。"],
  docs_create: ["创建和查找文档", "写文档、按关键词找文档，写完立刻分享给你。"],
  wiki_manage: ["整理知识库", "把文档放进知识库：新建页面、把已有文档移进去、调整目录结构，也能读里面的任何内容。"],
  base_create: ["管理多维表格", "创建多维表格，并增删改查其中的记录和字段。"],
  base_automation: ["多维表格自动化", "把多维表格接到 Stevin：新增或修改一条记录就能触发一次运行。"],
}
const capability = (f: { key: string; title: string; enables: string }) => (lang === "zh" && CAPABILITY[f.key]) || [f.title, f.enables]
// A channel's capabilities are the tenant's scopes, granted in its admin console: each row
// offers a grant link, never a switch. Grant URLs come from core.
function Grants({ p, write, busy, onRecheck }: { p: Provider; write: boolean; busy: boolean; onRecheck: () => void }) {
  const rows = p.permissions ?? []
  const missing = rows.filter((f) => f.state !== "granted")
  return (
    <Section title={tr("能力")} hint={tr("{0} 项 · 只能使用已在 {1} 管理后台批准的权限", [rows.length, p.title])}
      action={write && <Button size="sm" variant="ghost" disabled={busy} onClick={onRecheck}><RefreshCw data-icon="inline-start" />{tr("已在后台授权？重新检测")}</Button>}>
      <div className="flex min-w-0 flex-col gap-3">
      {p.grant_all_urls.length > 0 && (
        <InfoPanel tone="warn" title={tr("待批准权限：{0} 项", [missing.length])} body={tr("每个链接都会打开 {0} 管理后台。权限批准后立即生效。", [p.title])}
          actions={p.grant_all_urls.map((g, i) => (
            <Button key={g.url} size="sm" variant="outline" asChild><a href={g.url} target="_blank" rel="noopener">
              {p.grant_all_urls.length === 1 ? tr("一次批准全部") : g.titles.length === 1 ? tr("批准「{0}」", [g.titles[0]]) : tr("批准第 {0} 组（{1} 项）", [i + 1, g.titles.length])}<ArrowUpRight data-icon="inline-end" />
            </a></Button>
          ))} />
      )}
      <Panel role="list">
        {rows.map((f) => (
          <PanelRow key={f.key} role="listitem" className="gap-4 py-3 max-sm:flex-wrap">
            <span className="w-48 shrink-0 truncate max-sm:w-[calc(100%-3rem)]">{capability(f)[0]}</span>
            <span className="min-w-0 flex-1 truncate text-muted-foreground max-sm:order-3 max-sm:basis-full">{capability(f)[1]}</span>
            <span className="ml-auto shrink-0 max-sm:order-2">{f.state === "granted" ? <StatusBadge tone="ok">{tr("已授权")}</StatusBadge> : f.grant_url
              ? <Button size="sm" variant="outline" className="bg-background" asChild title={(f.missing.length ? f.missing : f.scopes).join(", ")}><a href={f.grant_url} target="_blank" rel="noopener">{tr("去授权")}<ArrowUpRight data-icon="inline-end" /></a></Button>
              : <StatusBadge tone="warn">{tr("待授权")}</StatusBadge>}</span>
          </PanelRow>
        ))}
      </Panel>
      </div>
    </Section>
  )
}

// Settings edited after connecting: saved by re-running connect with only these fields, which
// core merges into the row (nothing the connect stored is disturbed).
function settingsValue(key: string, raw: string) {
  const value = raw.trim()
  if (!value) return key === "url_allow_hosts"
    ? tr("未设置，不能抓取任何主机")
    : key === "pkg_allow_names"
      ? tr("未设置，每次安装都需要审批")
      : tr("未设置")
  if (key === "url_allow_hosts" && value === "*") return tr("任意 https 主机")
  return value.split(",").map((part) => part.trim()).filter(Boolean).join(LIST_SEPARATOR)
}

function SettingsForm({ p, busy, write, onSave }: {
  p: Provider
  busy: boolean
  write: boolean
  onSave: (body: Record<string, string>, onSuccess: () => void) => void
}) {
  const [values, setValues] = React.useState(p.settings_values)
  const [editing, setEditing] = React.useState<string | null>(null)
  const [draft, setDraft] = React.useState("")
  const cancel = () => { setEditing(null); setDraft("") }
  const save = (event: React.FormEvent<HTMLFormElement>, key: string) => {
    event.preventDefault()
    if (busy || draft.trim() === (values[key] ?? "").trim()) return
    const nextValues = { ...values, [key]: draft.trim() }
    const body = Object.fromEntries(p.settings_form!.map((setting) => [setting, (nextValues[setting] ?? "").trim()]))
    onSave(body, () => { setValues(nextValues); cancel() })
  }
  return (
    <Section title={tr("设置")}>
      <Panel>
        {p.settings_form!.map((key) => {
          const value = values[key] ?? ""
          const unchanged = draft.trim() === value.trim()
          return (
            <PanelRow key={key} className="gap-3 py-2.5">
              <span className="w-32 shrink-0 text-muted-foreground">{fieldOf(key).label}</span>
              {editing === key ? (
                <form className="flex min-w-0 flex-1 flex-wrap items-center gap-2" onSubmit={(event) => save(event, key)}>
                  <Input
                    id={`s-${key}`}
                    aria-label={fieldOf(key).label}
                    placeholder={fieldOf(key).placeholder}
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    onKeyDown={(event) => { if (event.key === "Escape") { event.preventDefault(); cancel() } }}
                    autoFocus
                    className="min-w-0 flex-1 bg-background"
                  />
                  <Button type="submit" disabled={busy || unchanged}>{busy ? tr("保存中…") : tr("保存")}</Button>
                  <Button type="button" variant="ghost" onClick={cancel}>{tr("取消")}</Button>
                </form>
              ) : (
                <>
                  <span className={cn("min-w-0 flex-1 break-words", !value.trim() && "text-muted-foreground")}>{settingsValue(key, value)}</span>
                  {write && <Button size="sm" variant="outline" className="bg-background" disabled={busy} onClick={() => { setDraft(value); setEditing(key) }}>{tr("更改")}</Button>}
                </>
              )}
            </PanelRow>
          )
        })}
      </Panel>
    </Section>
  )
}

function DefaultRepo({ p, write }: { p: Provider; write: boolean }) {
  const queries = useQueryClient()
  const current = p.default_repo!
  const [editing, setEditing] = React.useState(false)
  const [draft, setDraft] = React.useState(current.repo ?? "")
  const repos = useQuery({ queryKey: ["integrations", "repos", p.id], queryFn: () => api<{ repos: string[] | { full_name: string }[] }>(`/api/${p.id}/repos`), enabled: editing, staleTime: 60_000 })
  const names = (repos.data?.repos ?? []).map((r) => typeof r === "string" ? r : r.full_name)
  const save = useMutation({
    mutationFn: (repo: string | null) => api(`/api/${p.id}/default-repo`, { method: "PUT", body: { repo } }),
    onSuccess: () => { setEditing(false); toast.success(tr("已保存")) },
    onError: (e) => toast.error(errorText(e)),
    onSettled: () => queries.invalidateQueries({ queryKey: ["integrations"] }),
  })
  return (
    <Section title={tr("默认仓库")}>
      <Panel className="flex min-h-14 flex-wrap items-center gap-2 py-2.5">
        {editing ? <>
          <Input list={`repos-${p.id}`} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="owner/name" className="max-w-xs bg-background font-mono text-sm dark:bg-background" aria-label={tr("默认仓库")} autoFocus />
          <datalist id={`repos-${p.id}`}>{names.map((n) => <option key={n} value={n} />)}</datalist>
          <Button disabled={save.isPending || !draft.trim()} onClick={() => save.mutate(draft.trim())}>{tr("保存")}</Button>
          <Button variant="ghost" onClick={() => setEditing(false)}>{tr("取消")}</Button>
          {repos.isLoading && <span className="text-xs text-muted-foreground">{tr("正在加载仓库…")}</span>}
        </> : <>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="text-sm break-all">{current.repo || <span className="text-muted-foreground">{tr("未设置 — 助手会主动询问")}</span>}</span>
            {current.repo && <span className="text-xs text-muted-foreground">{current.source === "env" ? tr("来自环境变量") : tr("在此设置")}</span>}
          </div>
          {write && <span className="ml-auto flex gap-2">
            <Button size="sm" variant="outline" className="bg-background" onClick={() => { setDraft(current.repo ?? ""); setEditing(true) }}>{current.repo ? tr("更改") : tr("设置")}</Button>
            {current.repo && current.source !== "env" && <Button size="sm" variant="ghost" disabled={save.isPending} onClick={() => save.mutate(null)}>{tr("清除")}</Button>}
          </span>}
        </>}
      </Panel>
    </Section>
  )
}

type ToolSurface = { provider: string; source: "custom" | "default"; tools: { slug: string; description: string; enabled: boolean }[] }
const TOOLS_SHOWN = 50
function toolName(p: Provider, slug: string) {
  const prefix = `${p.id.toUpperCase()}_`
  const words = (slug.startsWith(prefix) ? slug.slice(prefix.length) : slug).replace(/_/g, " ").toLowerCase()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

// Which of the provider's tools Stevin may call: core's GET /api/{id}/tools is the full
// surface with the enabled set marked, PUT saves a selection ({ tools: null } is core's default).
function Tools({ p, write }: { p: Provider; write: boolean }) {
  const queries = useQueryClient()
  const key = ["integrations", "tools", p.id]
  const load = () => api<ToolSurface>(`/api/${p.id}/tools`)
  const query = useQuery({ queryKey: key, queryFn: load, staleTime: 60_000 })
  const [draft, setDraft] = React.useState<Set<string> | null>(null)
  const [q, setQ] = React.useState("")
  const [filter, setFilter] = React.useState("on")
  // Where the tabs and the search field do not fit one line (a phone, a tablet beside the side
  // panel), the field is a 🔍 button, as a list page's; pressed, the field takes the tabs' place.
  // On a phone the tabs show the count of the chosen one only, as 活动's do.
  const COUNT = "text-muted-foreground tabular-nums @max-[24rem]:[[data-state=inactive]_&]:hidden"
  const [finding, setFinding] = React.useState(false)
  const field = React.useRef<HTMLInputElement>(null)
  const found = finding || !!q
  const unfind = () => { setQ(""); setFinding(false) }
  const save = useMutation({
    // The list may be a minute old and a save sends the whole selection, so the switches this
    // person moved are laid over what is saved now: a tool someone else just turned off stays off.
    mutationFn: async (moved: Record<string, boolean> | null) => {
      const now = moved && await queries.fetchQuery({ queryKey: key, queryFn: load, staleTime: 0 })
      const tools = now && moved ? now.tools.filter((t) => moved[t.slug] ?? t.enabled).map((t) => t.slug) : null
      return api(`/api/${p.id}/tools`, { method: "PUT", body: { tools } })
    },
    onSuccess: async () => { await queries.invalidateQueries({ queryKey: key }); setDraft(null); toast.success(tr("已保存")) },
    onError: (e) => toast.error(errorText(e)),
  })
  const all = React.useMemo(() => query.data?.tools ?? [], [query.data])
  const saved = React.useMemo(() => new Set(all.filter((t) => t.enabled).map((t) => t.slug)), [all])
  const on = draft ?? saved
  const changed = draft ? all.filter((t) => draft.has(t.slug) !== saved.has(t.slug)).length : 0
  const needle = q.trim().toLowerCase()
  // The tabs sort by what is saved, so a row stays put while it is being switched.
  const shown = all.filter((t) => (filter === "all" || (filter === "on") === saved.has(t.slug) || (!!draft && draft.has(t.slug) !== saved.has(t.slug)))
    && (!needle || t.slug.toLowerCase().includes(needle) || t.description.toLowerCase().includes(needle)))
  const toggle = (slug: string) => { const next = new Set(on); if (next.has(slug)) next.delete(slug); else next.add(slug); setDraft(next.size === saved.size && [...next].every((x) => saved.has(x)) ? null : next) }
  // GITHUB_CREATE_AN_ISSUE reads as "Create an issue"; the slug itself stays underneath.
  return (
    <div className="flex min-w-0 flex-col gap-3">
      {query.isLoading ? <Panel role="status" aria-busy="true" aria-label={tr("正在加载工具…")} className="flex flex-col gap-4 py-4">{[0, 1, 2, 3].map((i) => <div key={i} className="flex items-center gap-3"><div className="flex flex-1 flex-col gap-2"><Skeleton className="h-3.5 w-44 bg-background" /><Skeleton className="h-3 w-80 max-w-full bg-background" /></div><Skeleton className="h-5 w-9 rounded-full bg-background" /></div>)}</Panel>
        : query.isError ? <span className="text-sm text-muted-foreground">{errorText(query.error)}</span>
        : <>
          <div className="@container">
          <div className="flex flex-wrap items-center gap-2 @max-[34rem]:flex-nowrap">
            <Tabs value={filter} onValueChange={setFilter} className={cn("min-w-0", found && "@max-[34rem]:hidden")}>
              <TabsList className="max-w-full justify-start overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                <TabsTrigger value="on" aria-controls={undefined} className="gap-1.5 px-3">{tr("已启用")}<span className={COUNT}>{on.size}</span></TabsTrigger>
                <TabsTrigger value="off" aria-controls={undefined} className="gap-1.5 px-3">{tr("已停用")}<span className={COUNT}>{all.length - on.size}</span></TabsTrigger>
                <TabsTrigger value="all" aria-controls={undefined} className="gap-1.5 px-3">{tr("全部")}<span className={COUNT}>{all.length}</span></TabsTrigger>
              </TabsList>
            </Tabs>
            <IconTip label={tr("搜索工具")}>
              <Button variant="ghost" size="icon" aria-label={tr("搜索工具")} className={cn("ml-auto @[34rem]:hidden", found && "hidden")} onClick={() => { setFinding(true); setTimeout(() => field.current?.focus()) }}><Search /></Button>
            </IconTip>
            {write && query.data?.source === "custom" && !draft && <Button size="sm" variant="ghost" className="@[34rem]:ml-auto" disabled={save.isPending} onClick={() => save.mutate(null)}><RotateCw data-icon="inline-start" />{tr("恢复默认")}</Button>}
            <InputGroup className={cn("w-56 @max-[34rem]:w-full", !(write && query.data?.source === "custom" && !draft) && "ml-auto", !found && "@max-[34rem]:hidden")}>
              <InputGroupAddon><Search /></InputGroupAddon>
              <InputGroupInput ref={field} value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("搜索工具")} aria-label={tr("搜索工具")}
                onKeyDown={(e) => { if (e.key === "Escape" && found) { e.stopPropagation(); unfind() } }} onBlur={() => { if (!q) setFinding(false) }} />
              <InputGroupAddon align="inline-end" className="@[34rem]:hidden"><InputGroupButton size="icon-xs" aria-label={tr("关闭搜索")} onClick={unfind}><X /></InputGroupButton></InputGroupAddon>
            </InputGroup>
          </div>
          </div>
          {shown.length === 0 ? <InlineEmpty>{needle ? tr("没有与「{0}」匹配的工具", [q.trim()]) : filter === "on" ? tr("还没有启用任何工具") : tr("暂无工具")}</InlineEmpty> : (
            <Panel>
              {shown.slice(0, TOOLS_SHOWN).map((t) => (
                <PanelRow key={t.slug} asChild className="cursor-pointer gap-4 py-3 max-sm:flex-wrap">
                  <label>
                    <span className="w-48 shrink-0 truncate max-sm:w-[calc(100%-3rem)]">{toolName(p, t.slug)}</span>
                    <span className="min-w-0 flex-1 truncate text-muted-foreground max-sm:order-3 max-sm:basis-full">{t.slug}{t.description && ` · ${t.description}`}</span>
                    <Switch className="max-sm:ml-auto max-sm:order-2" checked={on.has(t.slug)} disabled={!write || save.isPending} onCheckedChange={() => toggle(t.slug)} aria-label={t.slug} />
                  </label>
                </PanelRow>
              ))}
            </Panel>
          )}
          {shown.length > TOOLS_SHOWN && <span className="text-xs text-muted-foreground">{tr("还有 {0} 个，搜索以缩小范围", [shown.length - TOOLS_SHOWN])}</span>}
          {draft && <div className="sticky bottom-4 z-10 flex items-center gap-2 rounded-xl border bg-popover py-2 pr-2 pl-4">
            <span className="min-w-0 text-sm">{draft.size === 0 ? tr("至少保留一个工具") : tr("{0} 项更改未保存", [changed])}</span>
            <Button size="sm" variant="secondary" className="ml-auto" disabled={save.isPending} onClick={() => setDraft(null)}>{tr("取消")}</Button>
            <Button size="sm" disabled={draft.size === 0 || save.isPending} onClick={() => save.mutate(Object.fromEntries(all.filter((t) => draft.has(t.slug) !== saved.has(t.slug)).map((t) => [t.slug, draft.has(t.slug)])))}>{save.isPending ? tr("保存中…") : tr("保存")}</Button>
          </div>}
        </>}
    </div>
  )
}
