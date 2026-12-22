// Connecting a plugin: its form or link, the attempt's state, publishing and sign-in.
import * as React from "react"
import { ArrowUpRight, Copy, RefreshCw } from "lucide-react"
import { toast } from "@/lib/toast"
import { CONNECTION_ROW, ConnectionInfo, HeadMore, InfoPanel, MeasuredClamp, PanelRow, Section } from "@/components/detail"
import { Button } from "@/components/ui/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { cn, ICON_LINK, TEXT_LINK } from "@/lib/utils"
import { tr } from "@/i18n"
import { usePersonName } from "@/lib/people"
import { stateOf, type Provider } from "@/lib/integrations"
import { blockedReasonFor, fieldOf, INFO_LABEL, INFO_VALUE, LIST_SEPARATOR, slackPendingSummary } from "@/components/integration-shared"
import { capability, toolName, type ToolSurface } from "@/components/integration-settings"

// What the in-flight connect has to say: waiting on you (with the link, or for Lark the link to
// copy and its QR), fetching the link, or failed.
export function SessionBanner({ p, onNewLink, busy = false, section = tr("连接状态") }: { p: Provider; onNewLink?: () => void; busy?: boolean; section?: string }) {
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

export function ConnectBlock({ p, blockedProviders, canConnect, write, permissionReason, busy, onConnect }: {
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

export function PluginConnectionInfo({ p, status, connected, tools, hasCapabilities, signInRequired, connectAction, headMoreItems, onPermissions }: {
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
  const personName = usePersonName()
  const copyable = new Set(["app_id", "mcp_server_id", "public_key"])
  const rows: { key: string; label: string; value: React.ReactNode; copyValue?: string }[] =
    Object.entries(p.info).filter(([, value]) => !!value).map(([key, value]) => ({
      key,
      label: INFO_LABEL[key] ?? key,
      value: key === "installed_by" ? personName(value) : INFO_VALUE[key]?.[value] ?? value,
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

export function PublishBanner({ p, write, busy, onPublish }: { p: Provider; write: boolean; busy: boolean; onPublish: () => void }) {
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

export function SsoBanner({ p, write, busy, onSetup }: { p: Provider; write: boolean; busy: boolean; onSetup: (confirm: boolean) => void }) {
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
