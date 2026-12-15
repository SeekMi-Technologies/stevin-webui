import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Check, Copy, Eye, EyeOff } from "lucide-react"

import feishuLogo from "@/assets/providers/feishu.png"
import slackLogo from "@/assets/providers/slack.png"
import { HelpTip } from "@/components/help-tip"
import { MenuSelect } from "@/components/menu-select"
import { SETTING_BUTTON, SETTING_CONTROL, SETTING_MENU, SETTING_ROWS, SETTING_TOKENS } from "@/components/settings"
import { StatusBadge } from "@/components/status"
import { useTheme } from "@/components/theme-provider"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { lang, setLang, tr, type Lang } from "@/i18n"
import { DEFAULT_MODEL, MODEL_ENDPOINT, type Account, type ModelKind } from "@/lib/account"
import { api, errorText } from "@/lib/api"
import { integrationsListQuery } from "@/lib/customize-queries"
import { navigate } from "@/lib/router"
import { openSettings } from "@/lib/settings-route"
import { DEFAULT_ZONE, TIMEZONE_ENDPOINT, zoneChoices, zoneLabel } from "@/lib/timezones"
import { toast } from "@/lib/toast"
import { cn } from "@/lib/utils"
import { useSession } from "@/session"

export type GetStartedDialogStep = "password" | "channel" | "invite" | "preferences"
export type ChatChannelProvider = "Slack" | "Feishu" | "Lark"

const PASSWORD_RULES = [
  { test: (v: string) => v.length >= 8, label: () => tr("至少 8 个字符"), error: () => tr("密码至少需要 8 个字符。") },
  { test: (v: string) => /\d/.test(v), label: () => tr("至少包含 1 个数字"), error: () => tr("密码至少需要包含 1 个数字。") },
  { test: (v: string) => /[^A-Za-z0-9\s]/.test(v), label: () => tr("至少包含 1 个特殊字符"), error: () => tr("密码至少需要包含 1 个特殊字符。") },
] as const

const ALL_CHANNELS: ChatChannelProvider[] = ["Slack", "Feishu", "Lark"]

function channelDisplayName(ch: ChatChannelProvider) {
  return ch === "Feishu" ? tr("飞书") : ch
}

export function GetStartedDialog({
  step,
  title,
  description,
  done,
  connectedChannels,
  canManageChannels,
  onClose,
  onCompleted,
  onDefer,
  onSwitchStep,
  checklistRef,
}: {
  step: GetStartedDialogStep | null
  title?: string
  description?: string
  done?: boolean
  connectedChannels: ChatChannelProvider[]
  canManageChannels?: boolean
  onClose: () => void
  onCompleted: (step: GetStartedDialogStep) => void
  onDefer?: (step: GetStartedDialogStep) => void
  onSwitchStep?: (step: GetStartedDialogStep) => void
  checklistRef?: React.RefObject<HTMLDivElement | null>
}) {
  const { live, me, can } = useSession()
  const isOwner = !me?.user.role || me.user.role === "owner"
  const canManageModels = !live || can("models:write")

  const accountQuery = useQuery({
    queryKey: ["account"],
    queryFn: () => api<Account>("/api/account"),
    enabled: live && step === "preferences",
  })

  const integrationsQuery = useQuery({
    ...integrationsListQuery,
    enabled: live && (step === "channel" || step === "invite" || step === "preferences") && can("integrations:read"),
  })

  const liveChannels: ChatChannelProvider[] = React.useMemo(() => {
    if (!live) return connectedChannels
    const list = integrationsQuery.data?.integrations
    if (!list) return connectedChannels
    const found: ChatChannelProvider[] = []
    if (list.some((p) => p.id === "slack" && p.connected)) found.push("Slack")
    if (list.some((p) => p.id === "feishu" && p.connected)) found.push("Feishu")
    if (list.some((p) => p.id === "lark" && p.connected)) found.push("Lark")
    return found
  }, [connectedChannels, integrationsQuery.data?.integrations, live])

  const dialogTitle = step === "password" ? tr("设置登录密码") : title

  const dialogDescription =
    step === "password"
      ? tr("修改密码后，所有设备都将退出登录，需要重新登录。")
      : description

  const deferCurrent =
    step && !done && onDefer
      ? () => {
          onDefer(step)
          onClose()
        }
      : undefined

  return (
    <Dialog open={!!step} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className={cn(
          step === "password"
            ? "sm:max-w-sm"
            : step === "preferences"
              ? "sm:max-w-lg"
              : "sm:max-w-md",
          SETTING_TOKENS,
        )}
        onOpenAutoFocus={(event) => {
          if (step !== "password") event.preventDefault()
        }}
        onCloseAutoFocus={(event) => {
          if (!step) return
          const trigger = checklistRef?.current?.querySelector<HTMLButtonElement>(`[data-setup-step="${step}"]`)
          if (trigger) {
            event.preventDefault()
            trigger.focus()
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>{dialogTitle}</DialogTitle>
          {dialogDescription && <DialogDescription>{dialogDescription}</DialogDescription>}
        </DialogHeader>
        {step === "password" && (
          <PasswordStepForm
            live={live}
            onCancel={onClose}
            onDefer={deferCurrent}
            onCompleted={() => onCompleted("password")}
          />
        )}
        {step === "channel" && (
          <ChannelStepForm
            isOwner={isOwner}
            channels={liveChannels}
            onClose={onClose}
            onDefer={deferCurrent}
          />
        )}
        {step === "invite" && (
          <InviteStepForm
            live={live}
            channels={liveChannels}
            onCancel={onClose}
            onDefer={deferCurrent}
            onCompleted={() => onCompleted("invite")}
          />
        )}
        {step === "preferences" && (
          <PreferencesStepForm
            live={live}
            canManageModels={canManageModels}
            canManageChannels={Boolean(canManageChannels)}
            channels={liveChannels}
            account={accountQuery.data}
            onCancel={onClose}
            onDefer={deferCurrent}
            onConnectChannel={onSwitchStep ? () => onSwitchStep("channel") : undefined}
            onCompleted={() => onCompleted("preferences")}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function PasswordStepForm({
  live,
  onCancel,
  onDefer,
  onCompleted,
}: {
  live: boolean
  onCancel: () => void
  onDefer?: () => void
  onCompleted: () => void
}) {
  const queries = useQueryClient()
  const [password, setPassword] = React.useState("")
  const [showPassword, setShowPassword] = React.useState(false)
  const [error, setError] = React.useState("")
  const allRulesOk = PASSWORD_RULES.every((rule) => rule.test(password))

  const save = useMutation({
    mutationFn: (value: string) => api("/api/account/credentials", { method: "POST", body: { password: value } }),
    onSuccess: () => {
      void queries.invalidateQueries({ queryKey: ["onboarding"] })
      void queries.invalidateQueries({ queryKey: ["account"] })
      void queries.invalidateQueries({ queryKey: ["me"] })
      onCompleted()
      onCancel()
      toast.success(tr("密码已修改，请重新登录"))
      window.setTimeout(() => window.location.assign("/login"), 800)
    },
    onError: (e) => setError(errorText(e)),
  })

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        const failed = PASSWORD_RULES.find((rule) => !rule.test(password))
        if (failed) {
          setError(failed.error())
          return
        }
        if (!live) {
          onCompleted()
          onCancel()
          toast.success(tr("密码已设置"))
          return
        }
        save.mutate(password)
      }}
    >
      <Field data-invalid={!!error || undefined}>
        <FieldLabel htmlFor="gs-password">{tr("新密码")}</FieldLabel>
        <div className="relative">
          <Input
            id="gs-password"
            type={showPassword ? "text" : "password"}
            className="pr-9"
            autoComplete="new-password"
            autoFocus
            disabled={save.isPending}
            value={password}
            onChange={(e) => { setPassword(e.target.value); setError("") }}
            aria-invalid={!!error || undefined}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="absolute inset-y-0 right-0.5 my-auto text-muted-foreground hover:bg-transparent hover:text-foreground active:translate-y-0! aria-pressed:text-foreground dark:hover:bg-transparent"
            aria-label={showPassword ? tr("隐藏密码") : tr("显示密码")}
            aria-pressed={showPassword}
            onClick={() => setShowPassword((v) => !v)}
          >
            {showPassword ? <EyeOff /> : <Eye />}
          </Button>
        </div>
        <ul className="mt-1 flex flex-col gap-1 text-xs" aria-label={tr("密码要求")}>
          {PASSWORD_RULES.map((rule) => {
            const ok = rule.test(password)
            const text = rule.label()
            return (
              <li key={text} className={cn("flex items-center gap-1.5 transition-colors", ok ? "text-success" : "text-muted-foreground")}>
                <span aria-hidden="true" className="inline-flex size-3.5 shrink-0 items-center justify-center">
                  {ok ? <Check className="size-3.5" /> : <span className="size-1 rounded-full bg-current opacity-60" />}
                </span>
                {text}
              </li>
            )
          })}
        </ul>
        {error && <FieldError className="text-xs">{error}</FieldError>}
      </Field>

      <DialogFooter className={onDefer ? "sm:justify-between" : undefined}>
        {onDefer && (
          <Button type="button" variant="ghost" className="text-muted-foreground" disabled={save.isPending} onClick={onDefer}>
            {tr("暂时不设置")}
          </Button>
        )}
        <div className="flex items-center gap-2">
          <Button type="button" variant="ghost" disabled={save.isPending} onClick={onCancel}>{tr("取消")}</Button>
          <Button type="submit" disabled={!allRulesOk || save.isPending}>{tr("保存密码")}</Button>
        </div>
      </DialogFooter>
    </form>
  )
}

function ChannelStepForm({
  isOwner,
  channels,
  onClose,
  onDefer,
}: {
  isOwner: boolean
  channels: ChatChannelProvider[]
  onClose: () => void
  onDefer?: () => void
}) {
  const choices: ChatChannelProvider[] = isOwner ? ALL_CHANNELS : ["Feishu", "Lark"]
  return (
    <div className="flex flex-col gap-4">
      <div className={SETTING_ROWS}>
        {choices.map((value) => {
          const name = channelDisplayName(value)
          const isConnected = channels.includes(value)
          const blockedByPair =
            (value === "Feishu" && channels.includes("Lark")) ||
            (value === "Lark" && channels.includes("Feishu"))
          return (
            <div key={value} className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-1">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border bg-background">
                  <img src={value === "Slack" ? slackLogo : feishuLogo} alt="" className="size-4 object-contain" />
                </span>
                <p className="min-w-0 truncate text-sm font-medium text-foreground">{name}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {isConnected ? (
                  <StatusBadge tone="ok">{tr("已连接")}</StatusBadge>
                ) : (
                  <Button
                    type="button"
                    variant="secondary"
                    className={SETTING_BUTTON}
                    disabled={blockedByPair}
                    onClick={() => {
                      onClose()
                      navigate(`integrations/${value.toLowerCase()}`)
                    }}
                  >
                    {tr("连接")}
                  </Button>
                )}
              </div>
            </div>
          )
        })}
      </div>
      {onDefer && (
        <DialogFooter className="sm:justify-between">
          <Button type="button" variant="ghost" className="text-muted-foreground" onClick={onDefer}>
            {tr("暂时不设置")}
          </Button>
          <Button type="button" variant="ghost" onClick={onClose}>{tr("关闭")}</Button>
        </DialogFooter>
      )}
    </div>
  )
}

function InviteStepForm({
  live,
  channels,
  onCancel,
  onDefer,
  onCompleted,
}: {
  live: boolean
  channels: ChatChannelProvider[]
  onCancel: () => void
  onDefer?: () => void
  onCompleted: () => void
}) {
  const queries = useQueryClient()
  const [inviteEmail, setInviteEmail] = React.useState("")
  const [inviteRole, setInviteRole] = React.useState<"member" | "admin" | "viewer">("member")
  const [error, setError] = React.useState("")
  const [copiedInvite, setCopiedInvite] = React.useState(false)

  const trimmed = inviteEmail.trim()
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)
  const loginUrl = `${window.location.origin}/login`
  const channelNames = channels.map((c) => channelDisplayName(c)).join(lang === "en" ? " or " : " 或 ")
  const inviteCopyText = tr("团队已开通 Stevin，打开链接后选择「使用 {0} 登录」即可直接加入：{1}", [channelNames, loginUrl])

  const sendInvite = useMutation({
    mutationFn: (body: { email: string; role: string }) =>
      api("/api/people/invite", { method: "POST", body }),
    onSuccess: (_, body) => {
      toast.success(tr("已发出邀请"), { description: body.email })
      void queries.invalidateQueries({ queryKey: ["people"] })
      void queries.invalidateQueries({ queryKey: ["onboarding"] })
      onCompleted()
      onCancel()
    },
    onError: (e) => setError(errorText(e)),
  })

  const copyInviteText = () => {
    navigator.clipboard?.writeText(inviteCopyText).catch(() => {})
    setCopiedInvite(true)
    onCompleted()
    window.setTimeout(() => setCopiedInvite(false), 2000)
  }

  return (
    <form
      noValidate
      className="flex min-w-0 flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (!trimmed || !validEmail) {
          setError(tr("请输入有效的邮箱地址。"))
          return
        }
        if (!live) {
          toast.success(tr("已发出邀请"), { description: trimmed })
          onCompleted()
          onCancel()
          return
        }
        sendInvite.mutate({ email: trimmed, role: inviteRole })
      }}
    >
      <div className="min-w-0 overflow-hidden rounded-lg border border-border/70 bg-surface-muted/35 p-3.5 text-xs">
        {channels.length === 0 ? (
          <div className="flex flex-col gap-1">
            <p className="font-medium text-foreground">{tr("尚未接入团队聊天工具 · 需通过邮箱邀请")}</p>
            <p className="leading-relaxed text-muted-foreground">
              {tr("当前需通过下方邮箱发送邀请，对方使用邮件验证码登录。接入 Slack、飞书或 Lark 后，工作区成员将可直接登录加入。")}
            </p>
          </div>
        ) : channels.includes("Slack") && (channels.includes("Feishu") || channels.includes("Lark")) ? (
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5">
                <img src={slackLogo} alt="" className="size-4 shrink-0 object-contain" />
                <img src={feishuLogo} alt="" className="size-4 shrink-0 object-contain" />
              </div>
              <p className="font-medium text-foreground">
                {channels.includes("Feishu")
                  ? tr("已接入 Slack + 飞书 · 团队成员可直接加入")
                  : tr("已接入 Slack + Lark · 团队成员可直接加入")}
              </p>
            </div>
            <ul className="flex list-disc flex-col gap-1.5 pl-4 leading-relaxed text-muted-foreground">
              <li>{tr("Slack：工作区正式成员无需邀请，可直接用 Slack 登录或在 Slack 里给 Stevin 发消息自动加入（默认 Member）。")}</li>
              <li>
                {channels.includes("Feishu")
                  ? tr("飞书：同企业成员无需邀请，可直接用飞书登录自动加入（默认 Member），也可在成员页同步通讯录。")
                  : tr("Lark：同企业成员无需邀请，可直接用 Lark 登录自动加入（默认 Member），也可在成员页同步通讯录。")}
              </li>
            </ul>
          </div>
        ) : channels.includes("Slack") ? (
          <div className="flex items-start gap-2.5">
            <img src={slackLogo} alt="" className="mt-0.5 size-4 shrink-0 object-contain" />
            <div className="flex flex-col gap-1">
              <p className="font-medium text-foreground">{tr("已接入 Slack · 工作区成员可直接加入")}</p>
              <p className="leading-relaxed text-muted-foreground">
                {tr("Slack 工作区正式成员无需邀请，可直接用 Slack 登录或在 Slack 里给 Stevin 发消息自动加入（默认 Member）。如需提前指定 Admin／Viewer 角色，或邀请不在 Slack 中的成员，再使用下方邮件邀请。")}
              </p>
            </div>
          </div>
        ) : (
          <div className="flex items-start gap-2.5">
            <img src={feishuLogo} alt="" className="mt-0.5 size-4 shrink-0 object-contain" />
            <div className="flex flex-col gap-1">
              <p className="font-medium text-foreground">
                {channels.includes("Feishu")
                  ? tr("已接入飞书 · 同企业成员可直接登录")
                  : tr("已接入 Lark · 同企业成员可直接登录")}
              </p>
              <p className="leading-relaxed text-muted-foreground">
                {channels.includes("Feishu")
                  ? tr("同企业成员无需邀请，可直接用飞书登录自动加入（默认 Member），也可在成员页同步通讯录。如需开通邮箱登录或提前指定 Admin／Viewer 角色，使用下方邮件邀请。")
                  : tr("同企业成员无需邀请，可直接用 Lark 登录自动加入（默认 Member），也可在成员页同步通讯录。如需开通邮箱登录或提前指定 Admin／Viewer 角色，使用下方邮件邀请。")}
              </p>
            </div>
          </div>
        )}
        {channels.length > 0 && (
          <div className="mt-3 flex min-w-0 flex-col gap-2 border-t border-border/60 pt-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-muted-foreground">{tr("快捷邀请文案")}</span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="h-6 shrink-0 gap-1.5 px-2 text-[11px]"
                onClick={copyInviteText}
              >
                {copiedInvite ? <Check className="size-3 text-success" /> : <Copy className="size-3" />}
                {copiedInvite ? tr("已复制") : tr("复制邀请文案")}
              </Button>
            </div>
            <p className="break-words rounded-md border border-border/60 bg-background px-2.5 py-2 text-[11px] leading-relaxed text-foreground/90 select-all">
              {inviteCopyText}
            </p>
          </div>
        )}
      </div>

      <Field data-invalid={!!error || undefined} className="border-t border-border/60 pt-3.5">
        <FieldLabel htmlFor="gs-invite-email">{tr("通过邮箱邀请")}</FieldLabel>
        <div className="flex items-center gap-2">
          <Input
            id="gs-invite-email"
            type="email"
            placeholder="name@company.com"
            className="flex-1"
            disabled={sendInvite.isPending}
            value={inviteEmail}
            onChange={(e) => { setInviteEmail(e.target.value); setError("") }}
            aria-invalid={!!error || undefined}
          />
          <MenuSelect
            label={tr("角色")}
            value={inviteRole}
            onValueChange={(v) => setInviteRole(v as "member" | "admin" | "viewer")}
            align="end"
            className={SETTING_CONTROL}
            contentClassName={SETTING_MENU}
            options={[
              { value: "member", label: "Member" },
              { value: "admin", label: "Admin" },
              { value: "viewer", label: "Viewer" },
            ]}
          />
        </div>
        {error && <FieldError className="text-xs">{error}</FieldError>}
      </Field>

      <DialogFooter className="sm:justify-between">
        <div className="flex items-center gap-1">
          {onDefer && (
            <Button type="button" variant="ghost" className="text-muted-foreground" disabled={sendInvite.isPending} onClick={onDefer}>
              {tr("暂时不设置")}
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              onCancel()
              navigate("people")
            }}
          >
            {tr("前往成员页")}
          </Button>
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" variant="ghost" disabled={sendInvite.isPending} onClick={onCancel}>{tr("取消")}</Button>
          <Button type="submit" disabled={!trimmed || sendInvite.isPending}>{tr("发送邀请")}</Button>
        </div>
      </DialogFooter>
    </form>
  )
}

function PreferencesStepForm({
  live,
  canManageModels,
  canManageChannels,
  channels,
  account,
  onCancel,
  onDefer,
  onConnectChannel,
  onCompleted,
}: {
  live: boolean
  canManageModels: boolean
  canManageChannels: boolean
  channels: ChatChannelProvider[]
  account?: Account
  onCancel: () => void
  onDefer?: () => void
  onConnectChannel?: () => void
  onCompleted: () => void
}) {
  const { me } = useSession()
  const queries = useQueryClient()
  const { theme, setTheme } = useTheme()
  const ids = account?.identities

  const initialPersonalZone = me?.user.timezone || DEFAULT_ZONE
  const initialOrgZone = me?.org_timezone || DEFAULT_ZONE
  const orgZoneFallback = me?.org_timezone || me?.default_timezone || "America/Los_Angeles"
  const deployZoneFallback = me?.default_timezone || "America/Los_Angeles"

  const [personalZone, setPersonalZone] = React.useState(initialPersonalZone)
  const [orgZone, setOrgZone] = React.useState(initialOrgZone)
  const [nextTheme, setNextTheme] = React.useState(theme)
  const [nextLang, setNextLang] = React.useState<Lang>(lang)

  const m = account?.models
  const initialChat = m?.chat ?? DEFAULT_MODEL
  const initialTask = m?.task ?? DEFAULT_MODEL
  const initialAuto = m?.automation ?? DEFAULT_MODEL
  const [chatDraft, setChatDraft] = React.useState<string | null>(null)
  const [taskDraft, setTaskDraft] = React.useState<string | null>(null)
  const [autoDraft, setAutoDraft] = React.useState<string | null>(null)
  const chatModel = chatDraft ?? initialChat
  const taskModel = taskDraft ?? initialTask
  const autoModel = autoDraft ?? initialAuto
  const [saving, setSaving] = React.useState(false)

  const personalZoneOptions = React.useMemo(
    () => [
      { value: DEFAULT_ZONE, label: `${tr("跟随工作区|时区")}（${zoneLabel(orgZoneFallback)}）` },
      ...zoneChoices(me?.user.timezone),
    ],
    [me?.user.timezone, orgZoneFallback],
  )
  const orgZoneOptions = React.useMemo(
    () => [
      { value: DEFAULT_ZONE, label: `${tr("部署默认|时区")}（${zoneLabel(deployZoneFallback)}）` },
      ...zoneChoices(me?.org_timezone),
    ],
    [deployZoneFallback, me?.org_timezone],
  )

  const modelOptions = React.useMemo(() => {
    if (!m) return []
    return [
      { value: DEFAULT_MODEL, label: tr("部署默认（{0}）", [m.deployment_default]) },
      ...m.choices.map((c) => ({ value: c.id, label: c.display_name })),
    ]
  }, [m])

  const planName = me?.plan_name || "Free"
  const isFreePlan = planName.toLowerCase() === "free"

  const dirty =
    personalZone !== initialPersonalZone ||
    nextTheme !== theme ||
    nextLang !== lang ||
    (canManageModels && orgZone !== initialOrgZone) ||
    (canManageModels && Boolean(m) && (chatModel !== initialChat || taskModel !== initialTask || autoModel !== initialAuto))

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    setSaving(true)
    try {
      const writes: Promise<unknown>[] = []
      if (live) {
        if (personalZone !== initialPersonalZone) {
          writes.push(api(TIMEZONE_ENDPOINT.personal, { method: "PUT", body: { timezone: personalZone === DEFAULT_ZONE ? null : personalZone } }))
        }
        if (canManageModels && orgZone !== initialOrgZone) {
          writes.push(api(TIMEZONE_ENDPOINT.org, { method: "PUT", body: { timezone: orgZone === DEFAULT_ZONE ? null : orgZone } }))
        }
        if (canManageModels && m) {
          const pairs: [ModelKind, string, string][] = [
            ["chat", chatModel, initialChat],
            ["task", taskModel, initialTask],
            ["automation", autoModel, initialAuto],
          ]
          for (const [kind, next, prev] of pairs) {
            if (next !== prev) {
              writes.push(api(MODEL_ENDPOINT[kind], { method: "PUT", body: { model: next === DEFAULT_MODEL ? null : next } }))
            }
          }
        }
      }
      if (nextTheme !== theme) setTheme(nextTheme)
      if (nextLang !== lang) setLang(nextLang)
      if (writes.length > 0) {
        await Promise.all(writes)
        void queries.invalidateQueries({ queryKey: ["me"] })
        void queries.invalidateQueries({ queryKey: ["account"] })
        toast.success(tr("已保存"))
      }
      onCompleted()
      onCancel()
    } catch (e) {
      toast.error(errorText(e))
    } finally {
      setSaving(false)
    }
  }

  const personalCard = (
    <div className="divide-y divide-border/60 rounded-lg border border-border/70 bg-surface-muted/25 px-3.5">
      <div className="flex flex-col gap-2 py-2.5">
        <div className="flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1 text-sm font-medium text-foreground">
            {tr("聊天身份")}
            <HelpTip size="icon-xs" label={tr("关于「{0}」", [tr("聊天身份")])}>
              {tr("关联你的聊天账号，让 Stevin 在私聊和群聊中识别你。")}
            </HelpTip>
          </span>
          {channels.length === 0 && (
            canManageChannels && onConnectChannel ? (
              <Button
                type="button"
                variant="secondary"
                className={SETTING_BUTTON}
                onClick={onConnectChannel}
              >
                {tr("去连接")}
              </Button>
            ) : (
              <span className="text-xs text-muted-foreground">{tr("等待管理员接入")}</span>
            )
          )}
        </div>
        {channels.length === 0 ? (
          canManageChannels && (
            <p className="text-xs text-muted-foreground">{tr("尚未接入聊天渠道")}</p>
          )
        ) : (
          <div className="divide-y divide-border/50 rounded-md border border-border/60 bg-background/80 px-2.5">
            {channels.map((ch) => {
              const channelLabel = channelDisplayName(ch)
              const linked = live
                ? ch === "Slack"
                  ? Boolean(ids?.slack_linked)
                  : Boolean(ids?.feishu_open_id)
                : false
              return (
                <div key={ch} className="flex items-center justify-between gap-3 py-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <img src={ch === "Slack" ? slackLogo : feishuLogo} alt="" className="size-4 shrink-0 object-contain" />
                    <span className="truncate text-[13px] font-medium text-foreground/90">{channelLabel}</span>
                  </div>
                  <div className="shrink-0">
                    {linked ? (
                      <StatusBadge tone="ok">{tr("已关联")}</StatusBadge>
                    ) : live && ch === "Slack" && ids?.slack_available ? (
                      <Button
                        type="button"
                        variant="secondary"
                        className={SETTING_BUTTON}
                        onClick={() => {
                          const form = document.createElement("form")
                          form.method = "post"
                          form.action = "/auth/sso/slack/link"
                          document.body.appendChild(form)
                          form.submit()
                        }}
                      >
                        {tr("关联")}
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="secondary"
                        className={SETTING_BUTTON}
                        onClick={() => {
                          if (ch === "Slack") {
                            onCancel()
                            openSettings("identities")
                          } else {
                            toast(tr("在 {0} 里打开 Stevin 发一句话，就会关联上", [channelLabel]))
                          }
                        }}
                      >
                        {tr("关联")}
                      </Button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-4 py-2.5">
        <span className="inline-flex items-center gap-1 text-sm font-medium text-foreground">
          {tr("个人时区")}
          <HelpTip size="icon-xs" label={tr("关于「{0}」", [tr("个人时区")])}>
            {tr("Stevin 按这个时区理解「明天」「下午 3 点」。没选时跟随工作区的时区。")}
          </HelpTip>
        </span>
        <MenuSelect
          label={tr("个人时区")}
          value={personalZone}
          onValueChange={setPersonalZone}
          align="end"
          className={SETTING_CONTROL}
          contentClassName={SETTING_MENU}
          options={personalZoneOptions}
        />
      </div>

      <div className="flex items-center justify-between gap-4 py-2.5">
        <span className="text-sm font-medium text-foreground">{tr("主题")}</span>
        <MenuSelect
          label={tr("主题")}
          value={nextTheme}
          onValueChange={(v) => setNextTheme(v as typeof nextTheme)}
          align="end"
          className={SETTING_CONTROL}
          contentClassName={SETTING_MENU}
          options={[
            { value: "light", label: tr("浅色") },
            { value: "dark", label: tr("深色") },
            { value: "system", label: tr("跟随系统") },
          ]}
        />
      </div>

      <div className="flex items-center justify-between gap-4 py-2.5">
        <span className="text-sm font-medium text-foreground">{tr("语言")}</span>
        <MenuSelect
          label={tr("语言")}
          value={nextLang}
          onValueChange={(v) => setNextLang(v as Lang)}
          align="end"
          className={SETTING_CONTROL}
          contentClassName={SETTING_MENU}
          options={[
            { value: "en", label: "English" },
            { value: "zh", label: "中文" },
          ]}
        />
      </div>
    </div>
  )

  const workspaceCard = (
    <div className="divide-y divide-border/60 rounded-lg border border-border/70 bg-surface-muted/25 px-3.5">
      <div className="flex items-center justify-between gap-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2 whitespace-nowrap">
          <span className="text-sm font-medium text-foreground">{tr("套餐")}</span>
          <Badge variant={isFreePlan ? "secondary" : "info"}>{planName}</Badge>
        </div>
        <Button
          type="button"
          variant={isFreePlan ? "default" : "secondary"}
          className={SETTING_BUTTON}
          onClick={() => {
            onCancel()
            openSettings("plan")
          }}
        >
          {isFreePlan ? tr("升级") : tr("查看套餐")}
        </Button>
      </div>

      <div className="flex items-center justify-between gap-4 py-2.5">
        <span className="inline-flex items-center gap-1 text-sm font-medium text-foreground">
          {tr("工作区时区")}
          <HelpTip size="icon-xs" label={tr("关于「{0}」", [tr("工作区时区")])}>
            {tr("成员没选自己的时区时用这个。")}
          </HelpTip>
        </span>
        <MenuSelect
          label={tr("工作区时区")}
          value={orgZone}
          onValueChange={setOrgZone}
          align="end"
          className={SETTING_CONTROL}
          contentClassName={SETTING_MENU}
          options={orgZoneOptions}
        />
      </div>

      {m && m.choices.length > 0 && (
        <div className="flex flex-col gap-2 py-2.5">
          <span className="text-sm font-medium text-foreground">{tr("默认模型")}</span>
          <div className="divide-y divide-border/50 rounded-md border border-border/60 bg-background/80 px-2.5">
            {[
              { label: tr("对话模型"), val: chatModel, set: setChatDraft },
              { label: tr("后台任务模型"), val: taskModel, set: setTaskDraft },
              { label: tr("自动化模型"), val: autoModel, set: setAutoDraft },
            ].map((row) => (
              <div key={row.label} className="flex items-center justify-between gap-4 py-2">
                <span className="text-[13px] font-medium text-foreground/90">{row.label}</span>
                <MenuSelect
                  label={row.label}
                  value={row.val}
                  onValueChange={row.set}
                  align="end"
                  className={SETTING_CONTROL}
                  contentClassName={SETTING_MENU}
                  options={modelOptions}
                />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )

  return (
    <form noValidate className="flex flex-col gap-4" onSubmit={(e) => void handleSubmit(e)}>
      {canManageModels ? (
        <Tabs defaultValue="personal" className="gap-3">
          <TabsList className="w-full">
            <TabsTrigger value="personal" className="flex-1">{tr("个人设置")}</TabsTrigger>
            <TabsTrigger value="workspace" className="flex-1">{tr("工作区设置")}</TabsTrigger>
          </TabsList>
          <TabsContent value="personal">{personalCard}</TabsContent>
          <TabsContent value="workspace">{workspaceCard}</TabsContent>
        </Tabs>
      ) : (
        personalCard
      )}

      <DialogFooter className={onDefer ? "sm:justify-between" : undefined}>
        {onDefer && (
          <Button type="button" variant="ghost" className="text-muted-foreground" disabled={saving} onClick={onDefer}>
            {tr("暂时不设置")}
          </Button>
        )}
        <div className="flex items-center gap-2">
          <Button type="button" variant="ghost" disabled={saving} onClick={onCancel}>{tr("取消")}</Button>
          <Button type="submit" disabled={saving}>
            {dirty ? tr("保存") : tr("确认")}
          </Button>
        </div>
      </DialogFooter>
    </form>
  )
}
