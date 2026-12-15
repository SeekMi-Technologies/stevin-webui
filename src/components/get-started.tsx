import * as React from "react"
import { useQuery } from "@tanstack/react-query"
import { Check, ChevronDown, ChevronUp, Minus } from "lucide-react"

import { GetStartedDialog, type ChatChannelProvider, type GetStartedDialogStep } from "@/components/get-started-dialogs"
import { HelpTip } from "@/components/help-tip"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Progress } from "@/components/ui/progress"
import { tr } from "@/i18n"
import { api } from "@/lib/api"
import { integrationsListQuery } from "@/lib/customize-queries"
import { STEP_LABEL, type OnboardingStep } from "@/lib/tasks"
import { cn } from "@/lib/utils"
import { useSession } from "@/session"

export type GetStartedItem = {
  key: string
  title: string
  description?: string
  hint?: string
  action: string
  done: boolean
  deferred?: boolean
  disabled?: boolean
  disabledText?: string
  href?: string
  onAction?: () => void
  onDefer?: () => void
}

type StepCopy = {
  title: string
  description?: string
  hint?: string
  action: string
}

const DIALOG_STEPS = new Set<string>(["password", "channel", "invite", "preferences"])

function isDialogStep(key: string): key is GetStartedDialogStep {
  return DIALOG_STEPS.has(key)
}

function copyForStep(key: string, role?: string): StepCopy {
  const isOwner = !role || role === "owner"
  switch (key) {
    case "password":
      return {
        title: tr("设置登录密码"),
        description: tr("为账号设置密码，之后可直接登录。"),
        action: tr("设置"),
      }
    case "channel":
      return {
        title: tr("连接团队聊天工具"),
        description: isOwner
          ? tr("连接 Slack、飞书或 Lark，在聊天中使用 Stevin。")
          : tr("连接飞书或 Lark，在聊天中使用 Stevin。"),
        hint: isOwner
          ? tr("同一时间仅可连接飞书或 Lark 中的一个。")
          : tr("同一时间仅可连接飞书或 Lark 中的一个；Slack 需由 Owner 连接。"),
        action: tr("连接"),
      }
    case "grant":
      return {
        title: tr("批准权限"),
        description: tr("确认工作区所需的应用授权，启用消息与工具能力。"),
        action: tr("批准"),
      }
    case "roster":
      return {
        title: tr("同步通讯录"),
        description: tr("同步团队成员名单，便于按角色分配权限。"),
        action: tr("同步"),
      }
    case "identity":
      return {
        title: tr("关联个人聊天账号"),
        description: tr("关联你的聊天账号，让 Stevin 在私聊和群聊中识别你。"),
        action: tr("关联"),
      }
    case "invite":
      return {
        title: tr("邀请成员"),
        description: tr("邀请团队成员加入工作区，一起协作使用 Stevin。"),
        action: tr("邀请"),
      }
    case "preferences":
      return {
        title: tr("确认工作区与个人设置"),
        description: tr("核对你的聊天身份、个人时区、界面语言与主题外观。"),
        action: tr("确认"),
      }
    default:
      return {
        title: STEP_LABEL[key] ?? key,
        action: tr("前往"),
      }
  }
}

const DEMO_STEPS: OnboardingStep[] = [
  { key: "password", done: false, href: "#account" },
  { key: "channel", done: false, href: "/plugins?tab=plugins" },
  { key: "invite", done: false, href: "/members" },
  { key: "preferences", done: false, href: "#general" },
]

function readFlag(key: string) {
  try {
    return localStorage.getItem(key) === "1"
  } catch {
    return false
  }
}

function writeFlag(key: string) {
  try {
    localStorage.setItem(key, "1")
  } catch {
    /* private browser */
  }
}

function clearFlag(key: string) {
  try {
    localStorage.removeItem(key)
  } catch {
    /* private browser */
  }
}

export function useGetStarted() {
  const { live, me, can } = useSession()
  const userKey = me?.user.email ?? me?.user.id ?? "demo"
  const setupKey = `stevin-setup-skipped:${userKey}`
  const [skippedKey, setSkippedKey] = React.useState<string | null>(() => (readFlag(setupKey) ? setupKey : null))
  const skipped = skippedKey === setupKey || readFlag(setupKey)

  const [localDone, setLocalDone] = React.useState<Record<string, boolean>>({})
  const [localDeferred, setLocalDeferred] = React.useState<Record<string, boolean>>({})
  const [editing, setEditing] = React.useState<GetStartedDialogStep | null>(null)
  const checklistRef = React.useRef<HTMLDivElement | null>(null)

  const markLocalDone = React.useCallback(
    (step: GetStartedDialogStep) => {
      writeFlag(`stevin-setup-done:${userKey}:${step}`)
      clearFlag(`stevin-setup-deferred:${userKey}:${step}`)
      setLocalDone((prev) => ({ ...prev, [step]: true }))
      setLocalDeferred((prev) => ({ ...prev, [step]: false }))
    },
    [userKey],
  )

  const deferStep = React.useCallback(
    (step: string) => {
      writeFlag(`stevin-setup-deferred:${userKey}:${step}`)
      setLocalDeferred((prev) => ({ ...prev, [step]: true }))
    },
    [userKey],
  )

  const isMarkedDone = React.useCallback(
    (step: string) => Boolean(localDone[step]) || readFlag(`stevin-setup-done:${userKey}:${step}`),
    [localDone, userKey],
  )

  const isDeferred = React.useCallback(
    (step: string) => {
      if (localDeferred[step] === false) return false
      return Boolean(localDeferred[step]) || readFlag(`stevin-setup-deferred:${userKey}:${step}`)
    },
    [localDeferred, userKey],
  )

  const onboarding = useQuery({
    queryKey: ["onboarding"],
    queryFn: () => api<{ steps: OnboardingStep[] }>("/api/onboarding"),
    enabled: live,
    staleTime: 30_000,
  })

  const canReadIntegrations = !live || can("integrations:read")
  const integrationsQuery = useQuery({
    ...integrationsListQuery,
    enabled: live && !skipped && canReadIntegrations,
    staleTime: 30_000,
  })

  const connectedChannels: ChatChannelProvider[] = React.useMemo(() => {
    if (!live) return ["Feishu"]
    const list = integrationsQuery.data?.integrations
    if (!list) return []
    const found: ChatChannelProvider[] = []
    if (list.some((p) => p.id === "slack" && p.connected)) found.push("Slack")
    if (list.some((p) => p.id === "feishu" && p.connected)) found.push("Feishu")
    if (list.some((p) => p.id === "lark" && p.connected)) found.push("Lark")
    return found
  }, [integrationsQuery.data?.integrations, live])

  const role = me?.user.role
  const canManageChannels = !live || can("integrations:write")
  const canManagePeople = !live || can("people:write")
  const liveSteps = onboarding.data?.steps

  const items: GetStartedItem[] = React.useMemo(() => {
    const rawSteps = live ? (liveSteps ?? []) : DEMO_STEPS
    if (live && rawSteps.length === 0) return []

    const byKey = new Map(rawSteps.map((s) => [s.key, s]))
    const hasFeishuOrLark = connectedChannels.includes("Feishu") || connectedChannels.includes("Lark")

    const ordered: OnboardingStep[] = []
    const pushIf = (step: OnboardingStep | undefined) => {
      if (step && !ordered.some((x) => x.key === step.key)) ordered.push(step)
    }

    pushIf(byKey.get("password"))
    if (canManageChannels) pushIf(byKey.get("channel"))
    // Feishu/Lark-specific permission grant & directory sync steps only apply when Feishu/Lark is connected.
    if (canManageChannels && hasFeishuOrLark) pushIf(byKey.get("grant"))
    if (canManagePeople && hasFeishuOrLark) pushIf(byKey.get("roster"))
    if (canManagePeople) {
      pushIf(byKey.get("invite") ?? { key: "invite", done: isMarkedDone("invite"), href: "/members" })
    }
    pushIf(byKey.get("preferences") ?? { key: "preferences", done: isMarkedDone("preferences"), href: "#general" })

    return ordered.map((s) => {
      const copy = copyForStep(s.key, role)
      const done = s.done || isMarkedDone(s.key)
      const deferred = !done && isDeferred(s.key)
      const opensDialog = isDialogStep(s.key)
      return {
        key: s.key,
        title: copy.title,
        description: copy.description,
        hint: copy.hint,
        action: copy.action,
        done,
        deferred,
        href: opensDialog ? undefined : s.href,
        onAction: opensDialog ? () => setEditing(s.key as GetStartedDialogStep) : undefined,
        onDefer: () => deferStep(s.key),
      }
    })
  }, [canManageChannels, canManagePeople, connectedChannels, deferStep, isDeferred, isMarkedDone, live, liveSteps, role])

  const skip = React.useCallback(() => {
    setSkippedKey(setupKey)
    writeFlag(setupKey)
  }, [setupKey])

  const activeItem = editing ? items.find((i) => i.key === editing) : undefined
  const hasTodo = items.some((s) => !s.done && !s.deferred)
  const completedOnce = items.length > 0 && !hasTodo

  // Once the user finishes (or handles) all steps, keep Get Started closed even if
  // an admin connects another channel later.
  React.useEffect(() => {
    if (completedOnce && !skipped) writeFlag(setupKey)
  }, [completedOnce, setupKey, skipped])

  const visible = !skipped && hasTodo

  const dialog = (
    <GetStartedDialog
      step={editing}
      title={activeItem?.title}
      description={activeItem?.description}
      done={activeItem?.done}
      connectedChannels={connectedChannels}
      canManageChannels={canManageChannels}
      onClose={() => setEditing(null)}
      onCompleted={markLocalDone}
      onDefer={deferStep}
      onSwitchStep={setEditing}
      checklistRef={checklistRef}
    />
  )

  return { items, visible, skip, checklistRef, dialog }
}

// Borderless checklist matching RecentActivitiesPreview's visual grammar:
// top hairline divider, quiet collapsible header, single-click rows with aligned verb buttons.
export function GetStartedSection({
  items,
  onSkip,
  defaultOpen = true,
  labels,
  checklistRef,
}: {
  items: GetStartedItem[]
  onSkip?: () => void
  defaultOpen?: boolean
  checklistRef?: React.RefObject<HTMLDivElement | null>
  labels?: {
    heading?: string
    skip?: string
    left?: (count: number) => string
    completed?: (count: number) => string
    moreInfo?: string
    waitingForAdmin?: string
  }
}) {
  const [open, setOpen] = React.useState(defaultOpen)
  const [doneOpen, setDoneOpen] = React.useState(false)

  const todo = items.filter((s) => !s.done && !s.deferred)
  const handled = items.filter((s) => s.done || s.deferred)
  const hasDeferred = handled.some((s) => s.deferred && !s.done)
  if (todo.length === 0) return null

  const progress = items.length > 0 ? Math.round((handled.length / items.length) * 100) : 0
  const firstActionableKey = todo.find((s) => !s.disabled)?.key ?? null

  const heading = labels?.heading ?? tr("开始使用")
  const skipLabel = labels?.skip ?? tr("跳过")
  const leftLabel = labels?.left ? labels.left(todo.length) : tr("还有 {0} 项待完成", [todo.length])
  const completedLabel = labels?.completed
    ? labels.completed(handled.length)
    : hasDeferred
      ? tr("已处理 {0} 项", [handled.length])
      : tr("已完成 {0} 项", [handled.length])
  const moreInfoLabel = labels?.moreInfo ?? tr("说明")
  const waitingLabel = labels?.waitingForAdmin ?? tr("等待管理员接入")

  return (
    <Collapsible
      open={open}
      onOpenChange={setOpen}
      className="flex w-full flex-col gap-1 border-t border-border/60 pt-4 text-left"
    >
      <div className="flex items-center justify-between px-2.5 pb-0.5">
        <CollapsibleTrigger asChild>
          <button
            type="button"
            className="-ml-1 inline-flex min-w-0 items-center gap-1.5 rounded-md px-1 py-0.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground"
          >
            <ChevronDown className={cn("size-3.5 shrink-0 transition-transform motion-reduce:transition-none", !open && "-rotate-90")} />
            <span className="shrink-0">{heading}</span>
            <span className="shrink-0 text-muted-foreground/80 tabular-nums">
              {handled.length}/{items.length}
            </span>
            <Progress
              aria-label={tr("设置进度 {0}/{1}", [handled.length, items.length])}
              value={progress}
              className="ml-0.5 hidden h-1 w-16 shrink-0 sm:block"
            />
            {!open && (
              <span className="hidden min-w-0 truncate font-normal text-muted-foreground/80 sm:inline">
                · {leftLabel}
              </span>
            )}
          </button>
        </CollapsibleTrigger>
        {onSkip && (
          <button
            type="button"
            onClick={onSkip}
            className="rounded-md px-1.5 py-0.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground"
          >
            {skipLabel}
          </button>
        )}
      </div>

      <CollapsibleContent>
        <div ref={checklistRef} className="flex flex-col gap-0.5">
          {todo.map((s) => {
            const isNext = s.key === firstActionableKey
            const buttonVariant = isNext ? "default" : "secondary"
            return (
              <div
                key={s.key}
                className="group flex items-center justify-between gap-3 rounded-lg px-2.5 py-1.5 transition-colors hover:bg-accent/60"
              >
                <div className="flex min-w-0 items-start gap-2.5">
                  <span
                    className={cn(
                      "mt-1 size-3.5 shrink-0 rounded-full border",
                      isNext ? "border-foreground/70 bg-background" : "border-muted-foreground/35 bg-background",
                    )}
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1">
                      <p className="text-sm font-normal leading-snug text-foreground">{s.title}</p>
                      {s.hint && (
                        <HelpTip size="icon-xs" label={moreInfoLabel} side="top">
                          {s.hint}
                        </HelpTip>
                      )}
                    </div>
                    {s.description && (
                      <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground/80">{s.description}</p>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {s.onDefer && !s.disabled && (
                    <button
                      type="button"
                      onClick={s.onDefer}
                      className="rounded-md px-1.5 py-1 text-xs text-muted-foreground/80 transition-opacity hover:text-foreground sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                    >
                      {tr("暂时不设置")}
                    </button>
                  )}
                  {s.disabled ? (
                    <span className="text-xs text-muted-foreground">{s.disabledText ?? waitingLabel}</span>
                  ) : s.href && !s.onAction ? (
                    <Button
                      asChild
                      size="sm"
                      variant={buttonVariant}
                      data-setup-step={s.key}
                      className="h-7 min-w-16 px-2.5 text-xs"
                    >
                      <a href={s.href}>{s.action}</a>
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant={buttonVariant}
                      data-setup-step={s.key}
                      className="h-7 min-w-16 px-2.5 text-xs"
                      onClick={s.onAction}
                    >
                      {s.action}
                    </Button>
                  )}
                </div>
              </div>
            )
          })}
        </div>

        {handled.length > 0 && (
          <Collapsible open={doneOpen} onOpenChange={setDoneOpen} className="mt-0.5">
            <CollapsibleTrigger asChild>
              <button
                type="button"
                className="flex h-8 w-full items-center justify-between rounded-lg px-2.5 text-left text-xs text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground outline-none focus-visible:ring-1 focus-visible:ring-info-border"
              >
                <span className="inline-flex items-center gap-2">
                  <Check className="size-3.5 text-success" />
                  {completedLabel}
                </span>
                <ChevronUp className={cn("size-3.5 shrink-0 transition-transform motion-reduce:transition-none", !doneOpen && "rotate-180")} />
              </button>
            </CollapsibleTrigger>
            <CollapsibleContent>
              <ul className="flex flex-col gap-0.5 pb-0.5">
                {handled.map((s) => {
                  const isDeferredItem = Boolean(s.deferred && !s.done)
                  const reopenLabel = isDeferredItem ? tr("去设置") : tr("修改")
                  const canReopen = Boolean(s.onAction || s.href)
                  const inner = (
                    <>
                      <span className="flex min-w-0 items-center gap-2.5">
                        {isDeferredItem ? (
                          <span className="flex size-3.5 shrink-0 items-center justify-center rounded-full border border-muted-foreground/40 text-muted-foreground">
                            <Minus className="size-2.5" strokeWidth={2.5} />
                          </span>
                        ) : (
                          <span className="flex size-3.5 shrink-0 items-center justify-center rounded-full bg-foreground/80 text-background">
                            <Check className="size-2.5" strokeWidth={3} />
                          </span>
                        )}
                        <span className={cn("truncate", !isDeferredItem && "line-through")}>{s.title}</span>
                        {isDeferredItem && (
                          <Badge variant="secondary" className="h-4 px-1.5 text-[10px] font-normal">
                            {tr("暂不设置")}
                          </Badge>
                        )}
                      </span>
                      {canReopen && (
                        <span className="shrink-0 text-[11px] font-medium text-muted-foreground transition-colors group-hover:text-foreground">
                          {reopenLabel}
                        </span>
                      )}
                    </>
                  )
                  return (
                    <li key={s.key}>
                      {s.onAction ? (
                        <button
                          type="button"
                          data-setup-step={s.key}
                          onClick={s.onAction}
                          className="group flex h-8 w-full items-center justify-between gap-3 rounded-lg px-2.5 text-left text-xs text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground outline-none focus-visible:ring-1 focus-visible:ring-info-border"
                        >
                          {inner}
                        </button>
                      ) : s.href ? (
                        <a
                          href={s.href}
                          data-setup-step={s.key}
                          className="group flex h-8 w-full items-center justify-between gap-3 rounded-lg px-2.5 text-left text-xs text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground outline-none focus-visible:ring-1 focus-visible:ring-info-border"
                        >
                          {inner}
                        </a>
                      ) : (
                        <div className="flex h-8 items-center justify-between gap-3 px-2.5 text-xs text-muted-foreground">
                          {inner}
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            </CollapsibleContent>
          </Collapsible>
        )}
      </CollapsibleContent>
    </Collapsible>
  )
}
