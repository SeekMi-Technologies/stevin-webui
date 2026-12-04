import { useRef, useState } from "react"
import { BookOpen, Check, Copy, ChevronDown, ChevronRight, ChevronUp, Eye, EyeOff, LockKeyhole, Mic, Monitor, Phone, RotateCcw, SlidersHorizontal, X } from "lucide-react"

import { ActivityPage } from "@/pages/activity"
import { VoiceLens } from "@/components/voice-lens"
import { MenuSelect } from "@/components/menu-select"
import { SettingRow, SETTING_BUTTON, SETTING_CONTROL, SETTING_MENU, SETTING_ROWS, SETTING_TOKENS } from "@/components/settings"
import { StatusBadge } from "@/components/status"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Progress } from "@/components/ui/progress"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { lang as defaultLang, type Lang } from "@/i18n"
import { HelpTip } from "@/components/help-tip"
import { TopBar } from "@/components/top-bar"
import { navigate } from "@/lib/router"
import { openSettings } from "@/lib/settings-route"
import { cn } from "@/lib/utils"
import feishuLogo from "@/assets/providers/feishu.png"
import slackLogo from "@/assets/providers/slack.png"

const ROLES = ["Owner", "Admin", "Member", "Viewer"] as const
type Role = typeof ROLES[number]
type Provider = "Slack" | "Feishu" | "Lark"
type StepKey = "password" | "channel" | "identity" | "invite" | "preferences"
type VoiceFieldKey = "persona" | "backchannel" | "interruption"
type ChannelPreset = "none" | "slack" | "feishu" | "lark" | "slack+feishu" | "slack+lark"
type Facts = { password: boolean; channels: Provider[]; identity: boolean; invite: boolean; preferences: boolean }

const CHANNEL_PRESETS: Record<ChannelPreset, Provider[]> = {
  none: [],
  slack: ["Slack"],
  feishu: ["Feishu"],
  lark: ["Lark"],
  "slack+feishu": ["Slack", "Feishu"],
  "slack+lark": ["Slack", "Lark"],
}
type Step = { key: StepKey; title: string; description: string; action: string; done: boolean; disabled?: boolean }

const PROVIDERS: Provider[] = ["Slack", "Feishu", "Lark"]

const DEMO_MODELS = ["gpt-5.1", "gpt-5.1-mini", "claude-sonnet-4.5", "deepseek-v3.2"] as const

const PASSWORD_RULES = [
  { test: (v: string) => v.length >= 8, en: "At least 8 characters", zh: "至少 8 个字符" },
  { test: (v: string) => /\d/.test(v), en: "At least 1 number", zh: "至少包含 1 个数字" },
  { test: (v: string) => /[^A-Za-z0-9\s]/.test(v), en: "At least 1 special character", zh: "至少包含 1 个特殊字符" },
] as const

function presetForScenario(scenario: string): ChannelPreset {
  return scenario === "connected" || scenario === "complete" ? "slack" : "none"
}

function initialFacts(scenario: string, preset: ChannelPreset = presetForScenario(scenario)): Facts {
  return {
    password: scenario !== "new",
    channels: [...CHANNEL_PRESETS[preset]],
    identity: scenario === "complete",
    invite: scenario === "complete",
    preferences: scenario === "complete",
  }
}

export function OnboardingDemoPage({ sub }: { sub?: string }) {
  const mode = sub === "live" ? "live" : "activity"
  const params = new URLSearchParams(location.search)
  const initialLocale: Lang = params.get("lang") === "zh" ? "zh" : params.get("lang") === "en" ? "en" : defaultLang

  const [locale, setLocale] = useState<Lang>(initialLocale)
  const [role, setRole] = useState<Role>("Owner")
  const initialScenario = params.get("state") || "new"
  const [scenario, setScenario] = useState(initialScenario)
  const [channelPreset, setChannelPreset] = useState<ChannelPreset>(() => presetForScenario(initialScenario))
  const [version, setVersion] = useState("after")
  const [revision, setRevision] = useState(0)
  const [facts, setFacts] = useState(() => initialFacts(initialScenario))
  const [hasNumber, setHasNumber] = useState(params.get("phone") === "1")
  const [openPrompts, setOpenPrompts] = useState(params.get("prompts") === "1")

  const t = (en: string, zh: string) => (locale === "zh" ? zh : en)

  const scenarios = [
    { value: "new", label: t("New user", "新账号") },
    { value: "waiting", label: t("No chat app", "未接入平台") },
    { value: "connected", label: t("Team connected", "团队已接入") },
    { value: "complete", label: t("Completed", "已完成") },
  ]

  function reset(nextScenario = scenario, nextPreset = presetForScenario(nextScenario)) {
    setChannelPreset(nextPreset)
    setFacts(initialFacts(nextScenario, nextPreset))
    setRevision((n) => n + 1)
  }

  function go(target: "activity" | "live") {
    const next = new URLSearchParams(location.search)
    next.set("demo", "onboarding")
    next.set("lang", locale)
    navigate(`/${target}?${next.toString()}`)
  }

  return (
    <div className="pb-16">
      {mode === "activity" ? (
        <SetupPreview
          key={`${role}-${scenario}-${revision}`}
          locale={locale}
          role={role}
          facts={facts}
          setFacts={setFacts}
          version={version}
        />
      ) : (
        <LiveDemoView
          key={`${role}-${revision}`}
          locale={locale}
          role={role}
          hasNumber={hasNumber}
          openOnMount={openPrompts}
          onPromptsChange={setOpenPrompts}
        />
      )}

      {/* Floating prototype switcher — stays completely outside product chrome */}
      <div className="fixed bottom-4 left-1/2 z-40 flex max-w-[calc(100vw-1.5rem)] -translate-x-1/2 flex-wrap items-center gap-1.5 rounded-full border bg-background/95 px-2.5 py-1.5 shadow-lg backdrop-blur">
        <div className="flex items-center rounded-full bg-muted p-0.5 text-xs">
          <button
            type="button"
            className={cn("rounded-full px-2.5 py-1 font-medium transition-colors", mode === "activity" ? "bg-background text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground")}
            onClick={() => go("activity")}
          >
            {t("Activity", "活动")}
          </button>
          <button
            type="button"
            className={cn("rounded-full px-2.5 py-1 font-medium transition-colors", mode === "live" ? "bg-background text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground")}
            onClick={() => go("live")}
          >
            {t("Live", "实时对话")}
          </button>
        </div>

        <span className="h-4 w-px bg-border" />

        <MenuSelect
          label={t("Role", "角色")}
          value={role}
          onValueChange={(value) => { setRole(value as Role); reset() }}
          options={ROLES.map((value) => ({ value, label: value }))}
          size="sm"
        />

        {mode === "activity" && version === "after" && (
          <>
            <MenuSelect
              label={t("State", "状态")}
              value={scenario}
              onValueChange={(value) => { setScenario(value); reset(value) }}
              options={scenarios}
              size="sm"
            />
            <MenuSelect
              label={t("Chat apps", "已接入平台")}
              value={channelPreset}
              onValueChange={(value) => {
                const next = value as ChannelPreset
                setChannelPreset(next)
                setFacts((prev) => ({ ...prev, channels: [...CHANNEL_PRESETS[next]] }))
              }}
              options={[
                { value: "none", label: t("No chat app", "未接入平台") },
                { value: "slack", label: "Slack" },
                { value: "feishu", label: t("Feishu", "飞书") },
                { value: "lark", label: "Lark" },
                { value: "slack+feishu", label: t("Slack + Feishu", "Slack + 飞书") },
                { value: "slack+lark", label: "Slack + Lark" },
              ]}
              size="sm"
            />
          </>
        )}

        {mode === "activity" && (
          <div className="flex items-center rounded-full bg-muted p-0.5 text-xs">
            <button
              type="button"
              className={cn("rounded-full px-2 py-0.5 font-medium transition-colors", version === "before" ? "bg-background text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground")}
              onClick={() => setVersion("before")}
            >
              {t("Current", "原版")}
            </button>
            <button
              type="button"
              className={cn("rounded-full px-2 py-0.5 font-medium transition-colors", version === "after" ? "bg-background text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground")}
              onClick={() => setVersion("after")}
            >
              {t("Proposed", "新版")}
            </button>
          </div>
        )}

        {mode === "live" && (role === "Owner" || role === "Admin") && (
          <MenuSelect
            label={t("Phone", "号码")}
            value={hasNumber ? "assigned" : "missing"}
            onValueChange={(value) => setHasNumber(value === "assigned")}
            options={[
              { value: "missing", label: t("No phone", "无号码") },
              { value: "assigned", label: "+1 (415) 555-0192" },
            ]}
            size="sm"
          />
        )}

        <Button
          variant="ghost"
          size="sm"
          className="h-7 rounded-full px-2 text-xs text-muted-foreground"
          onClick={() => setLocale((l) => (l === "en" ? "zh" : "en"))}
        >
          {locale === "en" ? "中文" : "EN"}
        </Button>

        <Button
          variant="ghost"
          size="icon-sm"
          className="size-7 rounded-full text-muted-foreground"
          aria-label={t("Reset", "重置")}
          onClick={() => reset()}
        >
          <RotateCcw className="size-3.5" />
        </Button>
      </div>
    </div>
  )
}

function SetupPreview({
  locale,
  role,
  facts,
  setFacts,
  version,
}: {
  locale: Lang
  role: Role
  facts: Facts
  setFacts: React.Dispatch<React.SetStateAction<Facts>>
  version: string
}) {
  const t = (en: string, zh: string) => (locale === "zh" ? zh : en)
  const checklistRef = useRef<HTMLDivElement>(null)
  const [expanded, setExpanded] = useState<string | null>(null)
  const [dismissed, setDismissed] = useState(false)
  const [doneOpen, setDoneOpen] = useState(true)
  const [editing, setEditing] = useState<StepKey | null>(null)

  const manager = role === "Owner" || role === "Admin"
  const providerName = (p: Provider) => (p === "Feishu" ? t("Feishu", "飞书") : p)
  const hasChannel = facts.channels.length > 0
  const channelSummary = facts.channels.map(providerName).join(" / ")

  const steps: Step[] = [
    {
      key: "password",
      title: t("Set your password", "设置登录密码"),
      description: t("Create a password so you can sign in directly to your account.", "为账号设置密码，之后可直接登录。"),
      action: t("Set password", "设置密码"),
      done: facts.password,
    },
    ...(role === "Owner" || (role === "Admin" && !hasChannel)
      ? [
          {
            key: "channel" as const,
            title: t("Connect a team chat", "连接团队聊天工具"),
            description:
              role === "Owner"
                ? t("Connect Slack, Feishu, or Lark so your team can message Stevin. Only one of Feishu or Lark can be connected at a time.", "连接 Slack、飞书或 Lark，让团队在聊天中使用 Stevin。同一时间仅可连接飞书或 Lark 中的一个。")
                : t("Connect Feishu or Lark so your team can message Stevin (only one can be connected at a time; Slack is Owner-only).", "连接飞书或 Lark，让团队在聊天中使用 Stevin（同一时间仅可二选一；Slack 需由 Owner 连接）。"),
            action: t("Connect", "去连接"),
            done: hasChannel,
          },
        ]
      : []),
    ...(role !== "Viewer"
      ? [
          {
            key: "identity" as const,
            title: t("Link your chat account", "关联个人聊天账号"),
            description: hasChannel
              ? t(`Link your ${channelSummary} account so Stevin recognizes you in DMs and channels.`, `关联你的 ${channelSummary} 账号，让 Stevin 在私聊和群聊中识别你。`)
              : manager
                ? t("Connect a team chat app first, then link your personal account.", "连接团队聊天工具后，即可关联个人账号。")
                : t("Available once a workspace admin connects Slack, Feishu, or Lark.", "管理员为团队接入 Slack、飞书或 Lark 后即可关联。"),
            action: hasChannel ? t(`Link ${channelSummary}`, `关联 ${channelSummary}`) : t("Connect a team chat", "去连接平台"),
            done: facts.identity,
            disabled: !hasChannel && !manager,
          },
        ]
      : []),
    ...(manager
      ? [
          {
            key: "invite" as const,
            title: t("Invite your team", "邀请成员"),
            description: t(
              "How teammates join depends on the team chat app connected to this workspace.",
              "成员加入方式取决于当前工作区接入的团队聊天工具。",
            ),
            action: t("Invite team", "邀请成员"),
            done: facts.invite,
          },
        ]
      : []),
    {
      key: "preferences",
      title: manager ? t("Workspace & personal settings", "确认工作区与个人设置") : t("Confirm your preferences", "确认个人偏好"),
      description: manager
        ? t("Review your time zone, language, appearance, and team defaults.", "核对你的个人时区、语言、外观以及团队默认时区。")
        : t("Check your time zone, language, and appearance.", "核对你的个人时区、界面语言与主题外观。"),
      action: t("Review settings", "检查设置"),
      done: facts.preferences,
    },
  ]

  const todo = steps.filter((s) => !s.done)
  const done = steps.filter((s) => s.done)
  const active = expanded === "" ? null : (expanded ?? todo[0]?.key ?? null)
  const currentStep = steps.find((s) => s.key === editing)
  const progress = steps.length > 0 ? Math.round((done.length / steps.length) * 100) : 0

  function complete(key: StepKey, provider?: Provider) {
    setFacts((state) => ({
      ...state,
      ...(key === "channel"
        ? { channels: provider ? (state.channels.includes(provider) ? state.channels : [...state.channels, provider]) : ["Slack"] }
        : { [key]: true }),
    }))
    setEditing(null)
    setExpanded(null)
  }

  function handleAction(s: Step) {
    if (s.key === "identity" && !hasChannel && manager) {
      setEditing("channel")
      return
    }
    setEditing(s.key)
  }

  const checklist = !dismissed && todo.length > 0 ? (
    <>
      <Card className="gap-0 py-0">
        <div className="flex items-center justify-between gap-4 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <h2 className="text-sm font-semibold text-foreground">{t("Get started", "开始使用")}</h2>
            <span className="text-xs text-muted-foreground tabular-nums">
              {t(`${done.length} of ${steps.length}`, `${done.length} / ${steps.length}`)}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <Progress value={progress} className="hidden h-1.5 w-24 sm:block" />
            <Button
              variant="ghost"
              size="icon-sm"
              className="size-6 text-muted-foreground"
              aria-label={t("Dismiss", "收起")}
              onClick={() => setDismissed(true)}
            >
              <X className="size-3.5" />
            </Button>
          </div>
        </div>

        <CardContent className="border-t p-1.5">
          <div ref={checklistRef} className="flex flex-col gap-0.5">
            {todo.map((s) => {
              const isOpen = active === s.key
              return (
                <Collapsible
                  key={s.key}
                  open={isOpen}
                  onOpenChange={(open) => setExpanded(open ? s.key : "")}
                  className={cn(
                    "rounded-lg transition-colors duration-150",
                    isOpen ? "bg-muted/50" : "hover:bg-muted/30",
                  )}
                >
                  <CollapsibleTrigger asChild>
                    <button
                      type="button"
                      data-setup-step={s.key}
                      className="flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left outline-none focus-visible:ring-1 focus-visible:ring-info-border"
                    >
                      <span
                        className={cn(
                          "size-4 shrink-0 rounded-full border transition-colors",
                          isOpen ? "border-primary bg-background" : "border-muted-foreground/35 bg-background",
                        )}
                      />
                      <span className="min-w-0 flex-1 text-sm font-medium text-foreground">{s.title}</span>
                      <ChevronDown
                        className={cn(
                          "size-3.5 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none",
                          !isOpen && "-rotate-90",
                        )}
                      />
                    </button>
                  </CollapsibleTrigger>

                  <CollapsibleContent className="px-2.5 pb-2.5 pl-9">
                    <div className="flex items-center gap-2">
                      <Button size="sm" className="h-7 px-3 text-xs" disabled={s.disabled} onClick={() => handleAction(s)}>
                        {s.action}
                      </Button>
                      {s.disabled && (
                        <span className="text-xs text-muted-foreground">
                          {t("Waiting for an admin to connect a team chat", "等待管理员连接团队聊天工具")}
                        </span>
                      )}
                    </div>
                  </CollapsibleContent>
                </Collapsible>
              )
            })}
          </div>

          {done.length > 0 && (
            <Collapsible open={doneOpen} onOpenChange={setDoneOpen} className="mt-1">
              <CollapsibleTrigger asChild>
                <button
                  type="button"
                  className="flex h-8 w-full items-center justify-between rounded-lg pr-2.5 pl-9 text-left text-xs text-muted-foreground transition-colors hover:bg-muted/30 hover:text-foreground outline-none focus-visible:ring-1 focus-visible:ring-info-border"
                >
                  <span>{t(`${done.length} completed`, `已完成 ${done.length} 项`)}</span>
                  <ChevronUp className={cn("size-3.5 shrink-0 transition-transform motion-reduce:transition-none", !doneOpen && "rotate-180")} />
                </button>
              </CollapsibleTrigger>
              <CollapsibleContent>
                <ul className="flex flex-col">
                  {done.map((s) => (
                    <li key={s.key} className="flex h-9 items-center gap-2.5 px-2.5 text-sm font-medium text-muted-foreground">
                      <span className="flex size-4 shrink-0 items-center justify-center rounded-full bg-foreground text-background">
                        <Check className="size-2.5" strokeWidth={3} />
                      </span>
                      <span className="truncate line-through">{s.title}</span>
                    </li>
                  ))}
                </ul>
              </CollapsibleContent>
            </Collapsible>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!editing} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent
          className={cn(editing === "password" ? "sm:max-w-sm" : "sm:max-w-md", SETTING_TOKENS)}
          onOpenAutoFocus={(event) => {
            if (editing !== "password") event.preventDefault()
          }}
          onCloseAutoFocus={(event) => {
            const next = checklistRef.current?.querySelector<HTMLButtonElement>(`[data-setup-step="${active}"]`)
            if (next) {
              event.preventDefault()
              next.focus()
            }
          }}
        >
          <DialogHeader>
            <DialogTitle>
              {editing === "password"
                ? t("Set a password", "设置登录密码")
                : editing === "identity"
                  ? t("Chat identities", "聊天身份")
                  : currentStep?.title}
            </DialogTitle>
            <DialogDescription>
              {editing === "password"
                ? t("After changing your password, all devices will be signed out and need to sign in again.", "修改密码后，所有设备都将退出登录，需要重新登录。")
                : editing === "identity"
                  ? t("Mainly for Feishu/Lark, or email accounts not yet auto-linked to Slack. Accounts signed in with Slack or auto-linked by email are marked complete automatically.", "主要针对飞书／Lark，或尚未自动关联 Slack 的邮箱账号。已通过 Slack 登录或自动关联的账号，该步骤会自动标记为已完成。")
                  : currentStep?.description}
            </DialogDescription>
          </DialogHeader>
          {editing && (
            <SetupForm
              key={editing}
              locale={locale}
              role={role}
              step={editing}
              manager={manager}
              channels={facts.channels}
              plan={facts.password && hasChannel && facts.identity && facts.preferences ? "Pro" : "Free"}
              onCancel={() => setEditing(null)}
              onComplete={complete}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  ) : undefined

  return (
    <ActivityPage
      onboardingPreview={version === "after" ? (checklist ?? <></>) : undefined}
      previewReadOnly={version === "after" && role === "Viewer"}
    />
  )
}

function SetupForm({
  locale,
  role,
  step,
  manager,
  channels,
  plan,
  onCancel,
  onComplete,
}: {
  locale: Lang
  role: Role
  step: StepKey
  manager: boolean
  channels: Provider[]
  plan: "Free" | "Pro"
  onCancel: () => void
  onComplete: (step: StepKey, provider?: Provider) => void
}) {
  const t = (en: string, zh: string) => (locale === "zh" ? zh : en)
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState("")
  const [zone, setZone] = useState("inherit")
  const [teamZone, setTeamZone] = useState("America/Los_Angeles")
  const [language, setLanguage] = useState<Lang>(locale)
  const [theme, setTheme] = useState("system")
  const [frontModel, setFrontModel] = useState("gpt-5.1-mini")
  const [taskModel, setTaskModel] = useState("gpt-5.1")
  const [autoModel, setAutoModel] = useState("gpt-5.1")
  const [inviteEmail, setInviteEmail] = useState("")
  const [inviteRole, setInviteRole] = useState<"member" | "admin" | "viewer">("member")
  const [copiedInvite, setCopiedInvite] = useState(false)

  const allRulesOk = PASSWORD_RULES.every((rule) => rule.test(password))
  const prefsDirty =
    zone !== "inherit" ||
    teamZone !== "America/Los_Angeles" ||
    language !== locale ||
    theme !== "system" ||
    frontModel !== "gpt-5.1-mini" ||
    taskModel !== "gpt-5.1" ||
    autoModel !== "gpt-5.1"

  const personalZones = [
    { value: "inherit", label: t("Follow workspace", "跟随工作区") },
    { value: "America/Los_Angeles", label: "America/Los_Angeles" },
    { value: "Asia/Shanghai", label: "Asia/Shanghai" },
    { value: "Europe/London", label: "Europe/London" },
  ]
  const workspaceZones = [
    { value: "America/Los_Angeles", label: "America/Los_Angeles" },
    { value: "Asia/Shanghai", label: "Asia/Shanghai" },
    { value: "Europe/London", label: "Europe/London" },
  ]

  if (step === "channel") {
    return (
      <div className="space-y-3">
        <div className={SETTING_ROWS}>
          {(role === "Owner" ? PROVIDERS : (["Feishu", "Lark"] as Provider[])).map((value) => {
            const name = value === "Feishu" ? t("Feishu", "飞书") : value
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
                    <StatusBadge tone="ok">{t("Connected", "已连接")}</StatusBadge>
                  ) : (
                    <Button
                      type="button"
                      variant="secondary"
                      className={SETTING_BUTTON}
                      disabled={blockedByPair}
                      onClick={() => {
                        onCancel()
                        navigate(`/customize?tab=plugins&details=${value.toLowerCase()}`)
                      }}
                    >
                      {t("Connect", "连接")}
                    </Button>
                  )}
                </div>
              </div>
            )
          })}
        </div>

      </div>
    )
  }

  if (step === "identity") {
    const activeChannels: Provider[] = channels.length > 0 ? channels : ["Slack"]
    return (
      <div className={SETTING_ROWS}>
        {activeChannels.map((ch) => {
          const channelLabel = ch === "Feishu" ? t("Feishu", "飞书") : ch
          return (
            <div key={ch} className="flex items-center justify-between gap-3 py-2">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border bg-background">
                  <img src={ch === "Slack" ? slackLogo : feishuLogo} alt="" className="size-4 object-contain" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground">{channelLabel}</p>
                  <p className="text-xs text-muted-foreground">
                    {ch === "Slack"
                      ? t("Only needed if your email account hasn’t auto-linked to Slack yet.", "仅当邮箱账号尚未自动关联 Slack 时需要手动关联。")
                      : t(`Open Stevin in ${channelLabel} and send a message to link.`, `在 ${channelLabel} 里打开 Stevin 发一句话，就会关联上。`)
                    }
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  className={SETTING_BUTTON}
                  onClick={() => onComplete("identity")}
                >
                  {t("Link", "关联")}
                </Button>
              </div>
            </div>
          )
        })}
      </div>
    )
  }

  if (step === "invite") {
    const trimmed = inviteEmail.trim()
    const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)
    const loginUrl = "https://kuei.stevin.app/login"
    const namesEn = channels.join(" or ")
    const namesZh = channels.map((c) => (c === "Feishu" ? "飞书" : c)).join(" 或 ")
    const inviteCopyText = t(
      `Stevin is ready for our team. Open ${loginUrl} and sign in with ${namesEn} to join directly.`,
      `团队已开通 Stevin，打开链接后选择「使用 ${namesZh} 登录」即可直接加入：${loginUrl}`,
    )
    const copyInviteText = () => {
      navigator.clipboard?.writeText(inviteCopyText).catch(() => {})
      setCopiedInvite(true)
      setTimeout(() => setCopiedInvite(false), 2000)
    }
    return (
      <form
        noValidate
        className="flex min-w-0 flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          if (!trimmed || !validEmail) {
            setError(t("Enter a valid email address.", "请输入有效的邮箱地址。"))
            return
          }
          onComplete("invite")
        }}
      >
        <div className="min-w-0 overflow-hidden rounded-lg border border-border/70 bg-surface-muted/35 p-3.5 text-xs">
          {channels.length === 0 ? (
            <div className="flex flex-col gap-1">
              <p className="font-medium text-foreground">{t("No team chat connected yet · Email invite required", "尚未接入团队聊天工具 · 需通过邮箱邀请")}</p>
              <p className="leading-relaxed text-muted-foreground">
                {t(
                  "Invite teammates by email below — they will sign in with a verification code. Once Slack, Feishu, or Lark is connected, workspace members can also sign in directly without an invite.",
                  "当前需通过下方邮箱发送邀请，对方使用邮件验证码登录。接入 Slack、飞书或 Lark 后，工作区成员将可直接登录加入。",
                )}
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
                    ? t("Slack + Feishu connected · Direct join enabled", "已接入 Slack + 飞书 · 团队成员可直接加入")
                    : t("Slack + Lark connected · Direct join enabled", "已接入 Slack + Lark · 团队成员可直接加入")}
                </p>
              </div>
              <ul className="flex flex-col gap-1.5 pl-4 leading-relaxed text-muted-foreground list-disc">
                <li>
                  {t(
                    "Slack: full workspace members can sign in with Slack or message Stevin directly without an invite (joins as Member).",
                    "Slack：工作区正式成员无需邀请，可直接用 Slack 登录或在 Slack 里给 Stevin 发消息自动加入（默认 Member）。",
                  )}
                </li>
                <li>
                  {channels.includes("Feishu")
                    ? t(
                        "Feishu: organization members can sign in with Feishu directly (joins as Member), or sync the directory in People.",
                        "飞书：同企业成员无需邀请，可直接用飞书登录自动加入（默认 Member），也可在成员页同步通讯录。",
                      )
                    : t(
                        "Lark: organization members can sign in with Lark directly (joins as Member), or sync the directory in People.",
                        "Lark：同企业成员无需邀请，可直接用 Lark 登录自动加入（默认 Member），也可在成员页同步通讯录。",
                      )}
                </li>
              </ul>
              <p className="leading-relaxed text-muted-foreground">
                {t(
                  "Use email invite below only to assign Admin/Viewer roles upfront or add teammates outside these workspaces.",
                  "如需提前指定 Admin／Viewer 角色，或邀请不在上述工作区中的成员，再使用下方邮件邀请。",
                )}
              </p>
            </div>
          ) : channels.includes("Slack") ? (
            <div className="flex items-start gap-2.5">
              <img src={slackLogo} alt="" className="mt-0.5 size-4 shrink-0 object-contain" />
              <div className="flex flex-col gap-1">
                <p className="font-medium text-foreground">{t("Slack connected · Direct join enabled", "已接入 Slack · 工作区成员可直接加入")}</p>
                <p className="leading-relaxed text-muted-foreground">
                  {t(
                    "Full Slack workspace members can sign in with Slack or message Stevin directly without an invite (joins as Member). Use email invite below only to assign Admin/Viewer roles upfront or add external email accounts.",
                    "Slack 工作区正式成员无需邀请，可直接用 Slack 登录或在 Slack 里给 Stevin 发消息自动加入（默认 Member）。如需提前指定 Admin／Viewer 角色，或邀请不在 Slack 中的成员，再使用下方邮件邀请。",
                  )}
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-2.5">
              <img src={feishuLogo} alt="" className="mt-0.5 size-4 shrink-0 object-contain" />
              <div className="flex flex-col gap-1">
                <p className="font-medium text-foreground">
                  {channels.includes("Feishu")
                    ? t("Feishu connected · Organization members can sign in directly", "已接入飞书 · 同企业成员可直接登录")
                    : t("Lark connected · Organization members can sign in directly", "已接入 Lark · 同企业成员可直接登录")}
                </p>
                <p className="leading-relaxed text-muted-foreground">
                  {channels.includes("Feishu")
                    ? t(
                        "Teammates in the same Feishu organization can sign in with Feishu directly (joins as Member), or you can sync the directory in People. Use email invite below for email sign-in or upfront Admin/Viewer roles.",
                        "同企业成员无需邀请，可直接用飞书登录自动加入（默认 Member），也可在成员页同步通讯录。如需开通邮箱登录或提前指定 Admin／Viewer 角色，使用下方邮件邀请。",
                      )
                    : t(
                        "Teammates in the same Lark organization can sign in with Lark directly (joins as Member), or you can sync the directory in People. Use email invite below for email sign-in or upfront Admin/Viewer roles.",
                        "同企业成员无需邀请，可直接用 Lark 登录自动加入（默认 Member），也可在成员页同步通讯录。如需开通邮箱登录或提前指定 Admin／Viewer 角色，使用下方邮件邀请。",
                      )}
                </p>
              </div>
            </div>
          )}
          {channels.length > 0 && (
            <div className="mt-3 flex min-w-0 flex-col gap-2 border-t border-border/60 pt-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-muted-foreground">
                  {t("Shareable invite message", "快捷邀请文案")}
                </span>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="h-6 shrink-0 gap-1.5 px-2 text-[11px]"
                  onClick={copyInviteText}
                >
                  {copiedInvite ? <Check className="size-3 text-success" /> : <Copy className="size-3" />}
                  {copiedInvite ? t("Copied", "已复制") : t("Copy invite message", "复制邀请文案")}
                </Button>
              </div>
              <p className="break-words rounded-md border border-border/60 bg-background px-2.5 py-2 text-[11px] leading-relaxed text-foreground/90 select-all">
                {inviteCopyText}
              </p>
            </div>
          )}
        </div>

        <Field data-invalid={!!error || undefined} className="border-t border-border/60 pt-3.5">
          <FieldLabel htmlFor="invite-email">{t("Invite by email", "通过邮箱邀请")}</FieldLabel>
          <div className="flex items-center gap-2">
            <Input
              id="invite-email"
              type="email"
              placeholder="name@company.com"
              className="flex-1"
              value={inviteEmail}
              onChange={(e) => { setInviteEmail(e.target.value); setError("") }}
              aria-invalid={!!error || undefined}
            />
            <MenuSelect
              label={t("Role", "角色")}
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
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              onCancel()
              navigate("/people")
            }}
          >
            {t("Open People", "前往成员页")}
          </Button>
          <div className="flex items-center gap-2">
            <Button type="button" variant="ghost" onClick={onCancel}>{t("Cancel", "取消")}</Button>
            <Button type="submit" disabled={!trimmed}>{t("Send invite", "发送邀请")}</Button>
          </div>
        </DialogFooter>
      </form>
    )
  }

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (step === "password") {
          const failed = PASSWORD_RULES.find((rule) => !rule.test(password))
          if (failed) {
            setError(t(`Password must contain: ${failed.en.toLowerCase()}.`, `密码要求：${failed.zh}。`))
            return
          }
        }
        onComplete(step)
      }}
    >
      {step === "password" && (
        <Field data-invalid={!!error || undefined}>
          <FieldLabel htmlFor="s-password">{t("New password", "新密码")}</FieldLabel>
          <div className="relative">
            <Input
              id="s-password"
              type={showPassword ? "text" : "password"}
              className="pr-9"
              autoComplete="new-password"
              autoFocus
              value={password}
              onChange={(e) => { setPassword(e.target.value); setError("") }}
              aria-invalid={!!error || undefined}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="absolute inset-y-0 right-0.5 my-auto text-muted-foreground hover:bg-transparent hover:text-foreground active:translate-y-0! aria-pressed:text-foreground dark:hover:bg-transparent"
              aria-label={showPassword ? t("Hide password", "隐藏密码") : t("Show password", "显示密码")}
              aria-pressed={showPassword}
              onClick={() => setShowPassword((v) => !v)}
            >
              {showPassword ? <EyeOff /> : <Eye />}
            </Button>
          </div>
          <ul className="mt-1 flex flex-col gap-1 text-xs" aria-label={t("Password requirements", "密码要求")}>
            {PASSWORD_RULES.map((rule) => {
              const ok = rule.test(password)
              return (
                <li key={rule.en} className={cn("flex items-center gap-1.5 transition-colors", ok ? "text-success" : "text-muted-foreground")}>
                  <span aria-hidden="true" className="inline-flex size-3.5 shrink-0 items-center justify-center">
                    {ok ? <Check className="size-3.5" /> : <span className="size-1 rounded-full bg-current opacity-60" />}
                  </span>
                  {t(rule.en, rule.zh)}
                </li>
              )
            })}
          </ul>
          {error && <FieldError className="text-xs">{error}</FieldError>}
        </Field>
      )}

      {step === "preferences" && (
        <FieldGroup className={SETTING_ROWS}>
          <div className="flex items-center justify-between gap-4 py-2.5">
            <span className="inline-flex items-center gap-1 text-sm font-medium text-foreground">
              {t("Personal time zone", "个人时区")}
              <HelpTip size="icon-xs" label={t("Personal time zone info", "个人时区说明")}>
                {t("Stevin uses this to understand “tomorrow” and “3 PM”. Follows workspace if unset.", "Stevin 按这个时区理解「明天」「下午 3 点」。没选时跟随工作区的时区。")}
              </HelpTip>
            </span>
            <MenuSelect label={t("Personal time zone", "个人时区")} value={zone} onValueChange={setZone} align="end" className={SETTING_CONTROL} contentClassName={SETTING_MENU} options={personalZones} />
          </div>

          {manager ? (
            <>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <span className="inline-flex items-center gap-1 text-sm font-medium text-foreground">
                  {t("Workspace time zone", "工作区时区")}
                  <HelpTip size="icon-xs" label={t("Workspace time zone info", "工作区时区说明")}>
                    {t("Used for members who haven’t picked their own.", "成员没选自己的时区时用这个。")}
                  </HelpTip>
                </span>
                <MenuSelect label={t("Workspace time zone", "工作区时区")} value={teamZone} onValueChange={setTeamZone} align="end" className={SETTING_CONTROL} contentClassName={SETTING_MENU} options={workspaceZones} />
              </div>

              <div className="flex items-center justify-between gap-4 py-2.5">
                <div className="flex min-w-0 items-center gap-2 whitespace-nowrap">
                  <span className="text-sm font-medium text-foreground">
                    {t("Plan", "套餐")}
                  </span>
                  <Badge variant={plan === "Free" ? "secondary" : "info"}>{plan}</Badge>
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {plan === "Free"
                      ? t("1,000 credits/mo", "1,000 credits/月")
                      : t("10,000 credits/mo", "10,000 credits/月")}
                  </span>
                </div>
                <Button
                  type="button"
                  variant={plan === "Free" ? "default" : "secondary"}
                  className={SETTING_BUTTON}
                  onClick={() => {
                    onCancel()
                    openSettings("plan")
                  }}
                >
                  {plan === "Free" ? t("Upgrade", "升级") : t("View plan", "查看套餐")}
                </Button>
              </div>

              <div className="flex flex-col gap-2 py-2.5">
                <span className="text-sm font-medium text-foreground">
                  {t("Default models", "默认模型")}
                </span>
                <div className="divide-y divide-border/60 rounded-lg border border-border/60 bg-surface-muted/30 px-3">
                  {[
                    {
                      label: t("Chat model", "对话模型"),
                      val: frontModel,
                      set: setFrontModel,
                    },
                    {
                      label: t("Background task model", "后台任务模型"),
                      val: taskModel,
                      set: setTaskModel,
                    },
                    {
                      label: t("Automation model", "自动化模型"),
                      val: autoModel,
                      set: setAutoModel,
                    },
                  ].map((m) => (
                    <div key={m.label} className="flex items-center justify-between gap-4 py-2">
                      <span className="text-[13px] font-medium text-foreground/90">{m.label}</span>
                      <MenuSelect
                        label={m.label}
                        value={m.val}
                        onValueChange={m.set}
                        align="end"
                        className={SETTING_CONTROL}
                        contentClassName={SETTING_MENU}
                        options={DEMO_MODELS.map((x) => ({ value: x, label: x }))}
                      />
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <>
              <SettingRow inline label={t("Theme", "主题")}>
                <MenuSelect
                  label={t("Theme", "主题")}
                  value={theme}
                  onValueChange={setTheme}
                  align="end"
                  className={SETTING_CONTROL}
                  contentClassName={SETTING_MENU}
                  options={[
                    { value: "light", label: t("Light", "浅色") },
                    { value: "dark", label: t("Dark", "深色") },
                    { value: "system", label: t("System", "跟随系统") },
                  ]}
                />
              </SettingRow>
              <SettingRow inline label={t("Language", "语言")}>
                <MenuSelect
                  label={t("Language", "语言")}
                  value={language}
                  onValueChange={(v) => setLanguage(v as Lang)}
                  align="end"
                  className={SETTING_CONTROL}
                  contentClassName={SETTING_MENU}
                  options={[
                    { value: "en", label: "English" },
                    { value: "zh", label: "中文" },
                  ]}
                />
              </SettingRow>
            </>
          )}
        </FieldGroup>
      )}

      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onCancel}>{t("Cancel", "取消")}</Button>
        <Button type="submit" disabled={(step === "password" && !allRulesOk) || (step === "preferences" && !prefsDirty)}>
          {step === "password" ? t("Save password", "保存密码") : t("Save", "保存")}
        </Button>
      </DialogFooter>
    </form>
  )
}

const DEFAULT_PROMPTS: Record<VoiceFieldKey, { en: string; zh: string }> = {
  persona: {
    en: "Speak warmly and directly. Keep answers concise and ask one question at a time.",
    zh: "语气自然直接，回答简洁明了，每次只追问一个关键问题。",
  },
  backchannel: {
    en: "Use brief, natural acknowledgements while listening without talking over the caller.",
    zh: "倾听时给出简短自然的回应，不打断对方发言。",
  },
  interruption: {
    en: "Pause immediately when the caller interrupts, listen fully, then resume from their point.",
    zh: "对方插话时立刻暂停，听完后再顺着对方的问题继续。",
  },
}

function LiveDemoView({
  locale,
  role,
  hasNumber,
  openOnMount,
  onPromptsChange,
}: {
  locale: Lang
  role: Role
  hasNumber: boolean
  openOnMount: boolean
  onPromptsChange: (open: boolean) => void
}) {
  const t = (en: string, zh: string) => (locale === "zh" ? zh : en)
  const [liveTab, setLiveTab] = useState("voice")
  const [audience, setAudience] = useState<"internal" | "external">("internal")
  const [editor, setEditor] = useState(openOnMount)
  const [editingField, setEditingField] = useState<VoiceFieldKey | null>(null)
  const [saved, setSaved] = useState<Record<"internal" | "external", Record<VoiceFieldKey, string>>>(() => ({
    internal: {
      persona: DEFAULT_PROMPTS.persona.en,
      backchannel: DEFAULT_PROMPTS.backchannel.en,
      interruption: DEFAULT_PROMPTS.interruption.en,
    },
    external: {
      persona: "Greet callers politely on behalf of the team. Collect context clearly and confirm next steps.",
      backchannel: DEFAULT_PROMPTS.backchannel.en,
      interruption: DEFAULT_PROMPTS.interruption.en,
    },
  }))
  const [draft, setDraft] = useState("")
  const [preview, setPreview] = useState(false)
  const [copiedPrompt, setCopiedPrompt] = useState(false)
  const [notice, setNotice] = useState("")
  const [advanced, setAdvanced] = useState(false)
  const [microphone, setMicrophone] = useState("default")

  const manager = role === "Owner" || role === "Admin"
  const canEdit = manager && (audience === "internal" || hasNumber)
  const activeEditingField = canEdit ? editingField : null
  const currentValues = saved[audience]

  const fields: { key: VoiceFieldKey; label: string; description: string }[] = [
    { key: "persona", label: t("Persona", "人设"), description: t("Stevin’s role, tone, and speaking style.", "定义 Stevin 的身份、语气和表达风格。") },
    { key: "backchannel", label: t("Listening responses", "插话反馈"), description: t("Short acknowledgements while listening.", "倾听时使用的简短回应。") },
    { key: "interruption", label: t("Interruptions", "打断处理"), description: t("How Stevin stops and resumes when interrupted.", "对方打断时如何暂停并衔接。") },
  ]

  function setSheetOpen(open: boolean) {
    if (!open && activeEditingField) return
    setEditor(open)
    onPromptsChange(open)
  }

  return (
    <div className="flex flex-col gap-4">
      {role !== "Viewer" && (
        <TopBar slot="actions">
          <Button onClick={() => setSheetOpen(true)}>
            <SlidersHorizontal data-icon="inline-start" />
            {t("Configure", "配置")}
          </Button>
        </TopBar>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Tabs value={liveTab} onValueChange={setLiveTab}>
          <TabsList>
            <TabsTrigger value="voice"><Mic />{t("Voice", "语音")}</TabsTrigger>
            <TabsTrigger value="transcript"><BookOpen />{t("Transcript", "逐字稿")}</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {role === "Viewer" ? (
        <div className="flex min-h-[60vh] flex-col items-center justify-center gap-2 text-center">
          <p className="text-sm font-medium text-foreground">{t("Live isn’t enabled for Viewers", "当前角色暂不可使用 Live")}</p>
          <p className="max-w-sm text-xs text-muted-foreground">
            {t("Ask your workspace owner to update your role or permissions if you need Live access.", "如需发起实时语音通话，请联系 Owner 调整你的角色或权限。")}
          </p>
        </div>
      ) : liveTab === "transcript" ? (
        <div className="flex min-h-[60vh] flex-col items-center justify-center gap-1.5 text-center">
          <p className="text-sm font-medium text-foreground">{t("No transcript yet", "暂无通话记录")}</p>
          <p className="text-xs text-muted-foreground">{t("Start a Live call to see spoken turns and delegated tasks here.", "开始实时通话后，对话逐字稿和后台任务会实时显示在这里。")}</p>
        </div>
      ) : (
        <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 text-center">
          <div className="h-28">
            <VoiceLens state="waiting" label={t("Ready for a call", "准备开始通话")} />
          </div>
          <p className="text-sm text-muted-foreground">{t("Just tell Stevin what you need.", "直接跟 Stevin 说要做什么。")}</p>
          <Button
            onClick={() =>
              setNotice(
                t("Ready · Uses your saved Internal calls voice prompt.", "已就绪 · 本次通话将使用已保存的内部通话提示词。"),
              )
            }
          >
            <Mic />
            {t("Start call", "开始通话")}
          </Button>
          <p className="text-xs text-muted-foreground">{t("Your microphone only turns on after you allow it.", "开始后会请求麦克风权限，你允许后才会开启。")}</p>
          {notice && (
            <div role="status" className="mt-2 flex items-center gap-2 rounded-lg border bg-muted/40 px-3 py-1.5 text-xs text-text-secondary">
              <span>{notice}</span>
              <Button variant="ghost" size="icon-sm" className="size-5" onClick={() => setNotice("")}>
                <X className="size-3" />
              </Button>
            </div>
          )}
        </div>
      )}

      <Sheet open={editor} onOpenChange={(open) => { setSheetOpen(open); if (!open) setPreview(false) }}>
        <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-lg" showCloseButton={!activeEditingField}>
          <SheetHeader className="border-b px-5 py-3.5">
            <SheetTitle>{t("Live configuration", "实时对话配置")}</SheetTitle>
            <SheetDescription>{t("Call device, phone line, and workspace voice prompts.", "通话设备、电话接入与工作区语音提示词。")}</SheetDescription>
          </SheetHeader>

          {preview ? (
            <div className="flex flex-1 flex-col gap-3 overflow-y-auto px-5 py-4">
              <div className="flex items-center justify-between gap-2">
                <Button variant="ghost" size="sm" className="-ml-2 h-7 text-xs" onClick={() => setPreview(false)}>
                  ← {t("Back to settings", "返回配置")}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  className="h-7 gap-1.5 text-xs"
                  onClick={() => {
                    const full = `Audience: ${audience === "internal" ? "Internal (Web Live)" : "External (Phone)"}\n\nPersona:\n${currentValues.persona}\n\nListening responses:\n${currentValues.backchannel}\n\nInterruptions:\n${currentValues.interruption}`
                    void navigator.clipboard?.writeText(full)
                    setCopiedPrompt(true)
                    window.setTimeout(() => setCopiedPrompt(false), 1800)
                  }}
                >
                  {copiedPrompt ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
                  {copiedPrompt ? t("Copied", "已复制") : t("Copy", "复制")}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                {audience === "internal"
                  ? t("Full instructions sent to Internal calls.", "内部通话实际生效的完整语音提示词。")
                  : t("Full instructions sent to External calls.", "外部来电实际生效的完整语音提示词。")}
              </p>
              <pre className="flex-1 overflow-auto whitespace-pre-wrap rounded-xl border border-border/70 bg-surface-muted/30 p-3.5 font-mono text-xs leading-relaxed text-foreground">
                {`Audience: ${audience === "internal" ? "Internal (Web Live)" : "External (Phone)"}\n\nPersona:\n${currentValues.persona}\n\nListening responses:\n${currentValues.backchannel}\n\nInterruptions:\n${currentValues.interruption}`}
              </pre>
            </div>
          ) : (
          <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
            <section className={cn("rounded-xl border border-border/70 bg-surface-muted/30 px-3.5 py-1", SETTING_TOKENS)}>
              <div className={SETTING_ROWS}>
                <SettingRow inline label={t("Microphone", "麦克风")}>
                  <MenuSelect
                    label={t("Microphone", "麦克风")}
                    value={microphone}
                    onValueChange={setMicrophone}
                    align="end"
                    className={SETTING_CONTROL}
                    contentClassName={SETTING_MENU}
                    options={[
                      { value: "default", label: t("System default", "系统默认") },
                      { value: "usb", label: t("Studio USB Mic", "USB 麦克风") },
                    ]}
                  />
                </SettingRow>
                <SettingRow inline label={t("Phone line", "电话接入")}>
                  <span className="text-sm tabular-nums text-muted-foreground">
                    {hasNumber ? "+1 (415) 555-0192" : t("Not configured", "未配置号码")}
                  </span>
                </SettingRow>
              </div>
            </section>

            {manager && (
              <div className="space-y-3">
                <div className="flex items-baseline justify-between gap-2">
                  <h4 className="text-sm font-semibold text-foreground">{t("Voice prompts", "语音提示词")}</h4>
                  <span className="text-xs text-muted-foreground">{t("Applies to new calls", "保存后对新通话生效")}</span>
                </div>
                <Tabs value={audience} onValueChange={(v) => { setAudience(v as "internal" | "external"); setEditingField(null) }} className="gap-3.5">
              <TabsList className="w-full">
                <TabsTrigger value="internal" disabled={!!activeEditingField} className="flex-1">
                  <Monitor />
                  {t("Internal calls", "内部通话")}
                </TabsTrigger>
                <TabsTrigger value="external" disabled={!!activeEditingField} className="flex-1">
                  <Phone />
                  {t("External calls", "外部来电")}
                  {!hasNumber && <LockKeyhole className="size-3 text-muted-foreground" />}
                </TabsTrigger>
              </TabsList>

              <TabsContent value={audience} className="space-y-3">
                {audience === "external" && !hasNumber && (
                  <Alert className="py-2.5">
                    <LockKeyhole />
                    <AlertTitle>{t("Phone number required", "需要配置工作区号码")}</AlertTitle>
                    <AlertDescription>
                      {t(
                        "Add a workspace phone number to edit external call prompts. Defaults remain read-only until then.",
                        "配置工作区电话号码后才能编辑外部来电提示词，目前仅可查看默认配置。",
                      )}
                    </AlertDescription>
                  </Alert>
                )}

                {audience === "external" && hasNumber && (
                  <div className="flex items-center justify-between rounded-lg border bg-muted/35 px-3 py-2 text-xs">
                    <div className="flex items-center gap-2">
                      <Phone className="size-3.5 text-muted-foreground" />
                      <span className="font-mono">+1 (415) 555-0192</span>
                    </div>
                    <StatusBadge tone="ok">{t("Ready", "已就绪")}</StatusBadge>
                  </div>
                )}

                <FieldGroup className={SETTING_ROWS}>
                  {fields.map((field) => {
                    const isEditing = activeEditingField === field.key
                    const value = currentValues[field.key]
                    return (
                      <div key={field.key} className="space-y-1.5 py-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-medium text-foreground">{field.label}</p>
                            <p className="text-xs text-muted-foreground">{field.description}</p>
                          </div>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-6 shrink-0 px-2 text-xs"
                            disabled={!canEdit || (!!activeEditingField && !isEditing)}
                            onClick={() => { setDraft(value); setEditingField(field.key) }}
                          >
                            {t("Edit", "编辑")}
                          </Button>
                        </div>
                        {isEditing ? (
                          <div className="space-y-2 pt-0.5">
                            <Textarea
                              aria-label={field.label}
                              value={draft}
                              onChange={(e) => setDraft(e.target.value)}
                              className="min-h-20 text-xs"
                            />
                            <div className="flex justify-end gap-1.5">
                              <Button variant="secondary" size="sm" className="h-7 text-xs" onClick={() => setEditingField(null)}>
                                {t("Cancel", "取消")}
                              </Button>
                              <Button
                                size="sm"
                                className="h-7 text-xs"
                                disabled={!canEdit}
                                onClick={() => {
                                  setSaved((state) => ({
                                    ...state,
                                    [audience]: { ...state[audience], [field.key]: draft },
                                  }))
                                  setEditingField(null)
                                  setNotice(t("Saved. Changes apply to new calls.", "已保存，修改将在下次通话生效。"))
                                }}
                              >
                                {t("Save", "保存")}
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <p className="rounded-md bg-muted/45 px-2.5 py-1.5 text-xs leading-relaxed text-text-secondary">
                            {value}
                          </p>
                        )}
                      </div>
                    )
                  })}
                </FieldGroup>

                <Collapsible open={advanced} onOpenChange={setAdvanced}>
                  <CollapsibleTrigger asChild>
                    <Button variant="ghost" size="sm" className="-ml-2 h-7 text-xs text-text-secondary">
                      <ChevronRight className={cn("size-3.5 transition-transform motion-reduce:transition-none", advanced && "rotate-90")} />
                      {t("Advanced rules", "高级规则")}
                    </Button>
                  </CollapsibleTrigger>
                  <CollapsibleContent className="pt-1.5">
                    <div className="space-y-1.5 rounded-lg border bg-muted/30 p-3 text-xs leading-relaxed text-text-secondary">
                      <p>
                        <span className="font-medium text-foreground">{t("Handoff rules", "转交规则")}</span>
                        {" — "}
                        {t("Defines when Stevin delegates work to the backend. Only Owners can change whether admins may edit handoff rules.", "决定何时将任务交给后台执行。仅 Owner 可调整是否允许 Admin 修改转交规则。")}
                      </p>
                      <p>
                        <span className="font-medium text-foreground">{t("Backend rules", "后端规则")}</span>
                        {" — "}
                        {t("Sent only to the backend Stevin for delegated work; never spoken aloud.", "仅发给后台执行任务的 Stevin，不会在语音中念出。")}
                      </p>
                      <p>
                        <span className="font-medium text-foreground">{t("Platform rules", "平台规则")}</span>
                        {" — "}
                        {t("Maintained by Stevin to keep call behavior safe and predictable.", "由平台统一维护，保障通话行为安全可控。")}
                      </p>
                    </div>
                  </CollapsibleContent>
                </Collapsible>
              </TabsContent>
                </Tabs>
              </div>
            )}
          </div>
          )}

          <SheetFooter className="flex-row items-center justify-between gap-2 border-t px-5 py-3">
            {manager && !preview ? (
              <Button variant="ghost" size="sm" className="h-7 text-xs" disabled={!!activeEditingField} onClick={() => setPreview(true)}>
                {t("Preview full prompt", "预览完整提示词")}
              </Button>
            ) : <span />}
            <Button
              size="sm"
              className="h-7 text-xs"
              disabled={!!activeEditingField}
              onClick={() => setSheetOpen(false)}
            >
              {t("Done", "完成")}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>




    </div>
  )
}
