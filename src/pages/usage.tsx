import * as React from "react"
import { ArrowUpRight, CheckCircle2, Clock, Info, Loader2, RefreshCw, X } from "lucide-react"
import { cn, TEXT_LINK } from "@/lib/utils"
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts"

import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Panel } from "@/components/detail"
import { SETTING_BADGE, SETTING_BUTTON, SETTING_PRIMARY_BUTTON } from "@/components/settings"
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { Progress } from "@/components/ui/progress"
import { byModel, daily, demoPlans } from "@/data"
import { lang, tr } from "@/i18n"
import { toast } from "@/lib/toast"
import { useMutation, useQuery } from "@tanstack/react-query"
import { api, ApiError, errorText } from "@/lib/api"
import { BILLING_PLANS_KEY, planLabel, useUsage, type Plans } from "@/lib/billing"
import { describePlan, type PlanTier } from "@/lib/plan-details"
import { BACKGROUND_CHECK_MS, BACKGROUND_POLL_MS, clearPendingBilling, CONFIRM_POLL_MS, CONFIRM_TIMEOUT_MS, initialBillingReturnState, normalizePlan, parseBillingReturn, readPendingBilling, savePendingBilling, settleBillingReturn, SILENT_CHECK_MS, SILENT_POLL_MS, stripBillingReturnParams, type BillingReturnState } from "@/lib/billing-return"
import { openSettings } from "@/lib/settings-route"
import { dayOf } from "@/lib/time"
import type { Account } from "@/lib/account"
import { humanizeModelId } from "@/lib/audit-log"
import { useSession } from "@/session"
import { Skeleton } from "@/components/ui/skeleton"

const config = { credits: { label: "Credits", color: "var(--chart-1)" } } satisfies ChartConfig
const included = 10000
const USAGE_CARD = "border border-border bg-transparent py-4"
const PLAN_BADGE = cn(SETTING_BADGE, "bg-info-soft/55")

// A part of 套餐 or 用量与限额, as a second-level page draws its parts: the heading on the page
// (a quiet note at its right), what it holds on a pale block under it.
function Part({ title, note, className, children }: { title: string; note?: string; className?: string; children: React.ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-2">
      <div className="flex min-h-6 items-center justify-between gap-3">
        <h4 className="text-base font-semibold">{title}</h4>
        {note && <span className="text-xs text-muted-foreground tabular-nums">{note}</span>}
      </div>
      <Panel className={cn(USAGE_CARD, className)}>{children}</Panel>
    </section>
  )
}

// What a pale block is about: its name (a badge beside it) and something at its right.
function PanelHead({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex min-h-7 flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <span className="flex items-center gap-2 text-sm font-medium">{children}</span>
      {action}
    </div>
  )
}

// One bar a day, as the automations' charts: credits are counted per day, so nothing is drawn
// between two days. Dates are M/D in both languages, evenly spaced from the first day.
function DailyChart({ days }: { days: { date: string; credits: number }[] }) {
  return (
    <ChartContainer config={config} className="aspect-auto h-52 w-full">
      <BarChart data={days} margin={{ top: 8, left: 0, right: 4 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="date" tickLine={false} axisLine={false} minTickGap={16} interval="equidistantPreserveStart" />
        <YAxis domain={[0, (max: number) => Math.ceil(max * 1.1)]} allowDecimals={false} tickLine={false} axisLine={false} width={40} />
        <ChartTooltip cursor={false} content={<ChartTooltipContent />} />
        <Bar isAnimationActive={false} dataKey="credits" fill="var(--color-credits)" radius={[2, 2, 0, 0]} maxBarSize={18} />
      </BarChart>
    </ChartContainer>
  )
}

function ModelBreakdown({ rows }: { rows: { id: string; label: string; credits: number; share: number }[] }) {
  const [expanded, setExpanded] = React.useState(false)
  const visible = expanded ? rows : rows.slice(0, 5)
  const hidden = rows.length - 5
  return (
    <div className="flex flex-col">
      <div className="divide-y divide-border">
        {visible.map((m) => (
          <div key={m.id} className="flex items-center gap-4 py-2.5">
            <span className="min-w-0 flex-1 truncate text-sm text-foreground" title={m.label}>{m.label}</span>
            <div className="hidden w-32 shrink-0 sm:block">
              <Progress aria-label={tr("模型 {0} 用量占比", [m.label])} value={m.share} className="h-1.5 [&_[data-slot=progress-indicator]]:bg-chart-1" />
            </div>
            <div className="flex shrink-0 items-baseline justify-end gap-3 tabular-nums">
              <span className="text-sm text-foreground">{m.credits.toLocaleString()}</span>
              <span className="w-9 text-right text-xs text-muted-foreground">{Math.round(m.share)}%</span>
            </div>
          </div>
        ))}
      </div>
      {hidden > 0 && (
        <div className="border-t border-border pt-2.5 pb-1">
          <Button variant="secondary" className={SETTING_BUTTON} onClick={() => setExpanded((v) => !v)}>
            {expanded ? tr("收起") : tr("显示全部 {0} 个模型", [rows.length])}
          </Button>
        </div>
      )}
    </div>
  )
}

export function UsagePage() {
  const { live } = useSession()
  return live ? <LiveUsage /> : <DemoUsage />
}

export function PlanPage() {
  const { live } = useSession()
  return live ? <LivePlan /> : <DemoPlan />
}

// A billing day has no time of day: the date alone.
const day = (iso: string) => dayOf(new Date(`${iso.slice(0, 10)}T00:00:00`), false)

function useBillingReturn() {
  const { can } = useSession()
  const canReadUsage = can("usage:read")
  const [state, setState] = React.useState(() => initialBillingReturnState(
    canReadUsage ? parseBillingReturn(window.location.search, readPendingBilling()) : null
  ))
  const pending = state.status === "refreshing" || state.status === "confirming" || state.status === "timeout"
  const signal = pending ? state.signal : null
  const usage = useUsage()
  const nextState = settleBillingReturn(state, usage.isSuccess ? usage.data.plan_name : undefined, usage.isFetchedAfterMount)
  if (nextState !== state) setState(nextState)

  // Keep the return URL while pending so a reload doesn't lose the Checkout session ID.
  React.useEffect(() => {
    if (pending || !canReadUsage) return
    const nextHref = stripBillingReturnParams(window.location.href)
    if (nextHref !== window.location.href) {
      history.replaceState(history.state, "", nextHref)
    }
    clearPendingBilling()
  }, [canReadUsage, pending])

  const { refetch } = usage
  React.useEffect(() => {
    if (!canReadUsage || !signal) return
    const poll = () => { void refetch({ cancelRefetch: false }) }
    if (state.status === "refreshing") {
      poll()
      if (!signal.targetTier) return
      const interval = setInterval(poll, SILENT_POLL_MS)
      const timer = setTimeout(() => {
        setState((current) => current.status === "refreshing" ? { status: "idle" } : current)
      }, SILENT_CHECK_MS)
      return () => {
        clearInterval(interval)
        clearTimeout(timer)
      }
    }
    const confirming = state.status === "confirming"
    if (confirming) poll()
    const interval = setInterval(poll, confirming ? CONFIRM_POLL_MS : BACKGROUND_POLL_MS)
    const timer = setTimeout(() => {
      clearInterval(interval)
      if (confirming) setState((current) => current.status === "confirming" ? { status: "timeout", signal } : current)
    }, confirming ? CONFIRM_TIMEOUT_MS : BACKGROUND_CHECK_MS)
    return () => {
      clearInterval(interval)
      clearTimeout(timer)
    }
  }, [canReadUsage, refetch, signal, state.status])

  const retry = React.useCallback(() => {
    setState((prev) => (prev.status === "timeout" ? { status: "confirming", signal: prev.signal } : prev))
  }, [])

  const dismiss = React.useCallback(() => {
    setState({ status: "idle" })
  }, [])

  return { usage, state, confirming: state.status === "confirming", retry, dismiss }
}

function BillingReturnBanner({ state, onRetry, onDismiss }: { state: BillingReturnState; onRetry: () => void; onDismiss: () => void }) {
  if (state.status === "idle" || state.status === "refreshing") return null
  if (state.status === "confirming") {
    const label = state.signal.kind === "checkout_success"
      ? tr("正在确认付款并更新套餐…")
      : tr("正在更新套餐状态…")
    return (
      <div role="status" aria-live="polite" className="flex items-center gap-2.5 rounded-lg border border-info-border/45 bg-info-soft/65 px-3.5 py-2.5 text-sm font-medium text-info dark:bg-info-soft/50">
        <Loader2 className="size-4 shrink-0 animate-spin text-info" aria-hidden="true" />
        <span>{label}</span>
      </div>
    )
  }
  if (state.status === "confirmed") {
    return (
      <div role="status" aria-live="polite" className="flex items-center justify-between gap-3 rounded-lg border border-success/30 bg-success-soft/80 px-3.5 py-2.5 text-sm font-medium text-success dark:bg-success-soft/60">
        <span className="flex items-center gap-2.5">
          <CheckCircle2 className="size-4 shrink-0 text-success" aria-hidden="true" />
          <span>{tr("已切换至 {0} 套餐", [planLabel(state.plan)])}</span>
        </span>
        <Button variant="ghost" size="icon-xs" className="text-success/75 hover:bg-success/10 hover:text-success" aria-label={tr("关闭")} onClick={onDismiss}>
          <X className="size-3.5" aria-hidden="true" />
        </Button>
      </div>
    )
  }
  if (state.status === "canceled") {
    return (
      <div role="status" aria-live="polite" className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/65 px-3.5 py-2.5 text-sm text-foreground">
        <span className="flex items-center gap-2.5">
          <Info className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span>{tr("已取消付款，当前套餐未变更。")}</span>
        </span>
        <Button variant="ghost" size="icon-xs" className="text-muted-foreground hover:text-foreground" aria-label={tr("关闭")} onClick={onDismiss}>
          <X className="size-3.5" aria-hidden="true" />
        </Button>
      </div>
    )
  }
  return (
    <div role="status" aria-live="polite" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warning/35 bg-warning-soft/85 px-3.5 py-2.5 text-sm font-medium text-warning dark:bg-warning-soft/60">
      <span className="flex items-center gap-2.5">
        <Clock className="size-4 shrink-0 text-warning" aria-hidden="true" />
        <span>{tr("暂时无法确认套餐是否已更新。")}</span>
      </span>
      <Button variant="outline" className="h-7 gap-1.5 rounded-lg border-warning/35 bg-background/85 px-2.5 text-sm font-normal text-foreground hover:bg-background" onClick={onRetry}>
        <RefreshCw className="size-3.5" aria-hidden="true" />
        {tr("再次检查")}
      </Button>
    </div>
  )
}

// Core's period: what is used of what is included, each day, each model.
function LiveUsage() {
  const { can } = useSession()
  const billingReturn = useBillingReturn()
  const { usage } = billingReturn
  const banner = <BillingReturnBanner state={billingReturn.state} onRetry={billingReturn.retry} onDismiss={billingReturn.dismiss} />
  // Core bills by model id; the names people know are in the account's model list (shared with
  // the settings sections, and empty below models:write, where the id is all there is).
  const account = useQuery({ queryKey: ["account"], queryFn: () => api<Account>("/api/account") })
  const named = (id: string) => account.data?.models.choices.find((c) => c.id === id)?.display_name ?? humanizeModelId(id, tr("跟随默认"))
  if (!can("usage:read")) return <p className="text-sm text-muted-foreground">{tr("查看用量需要相应权限。")}</p>
  const u = usage.data
  if (!u) return (
    <div className="flex flex-col gap-6">
      {banner}
      {usage.error ? <p className="text-sm text-destructive">{errorText(usage.error)}</p> :
        <div role="status" aria-busy="true" aria-label={tr("加载中")} className="flex flex-col gap-8">
          <div className="flex flex-col gap-3"><Skeleton className="h-4 w-24" /><Skeleton className="h-7 w-40" /><Skeleton className="h-2 w-full rounded-full" /><Skeleton className="h-3 w-56" /></div>
          <div className="flex flex-col gap-3"><Skeleton className="h-4 w-24" /><Skeleton className="h-40 w-full rounded-xl" /></div>
          <div className="flex flex-col gap-3">{[0, 1, 2].map((i) => <div key={i} className="flex items-center justify-between gap-4"><Skeleton className="h-3.5 w-40" /><Skeleton className="h-3.5 w-16" /></div>)}</div>
        </div>}
    </div>
  )
  const pct = Math.round(u.percent)
  const exhausted = u.included_tokens > 0
    ? u.used_tokens >= u.included_tokens
    : u.included_credits > 0
      ? u.used_credits >= u.included_credits
      : u.percent >= 100
  const almostOut = !exhausted && pct >= 100
  const days = u.daily.map((d) => ({ date: `${+d.date.slice(5, 7)}/${+d.date.slice(8, 10)}`, credits: d.credits }))
  const top = u.by_model[0]
  return (
    <div className="flex flex-col gap-6">
      {banner}
      <Panel className={cn(USAGE_CARD, "flex flex-col gap-3")}>
        <PanelHead action={<span className="text-xs text-muted-foreground">{day(u.period_start)} – {day(u.period_end)}</span>}>{tr("本计费周期")}<Badge variant="info" className={PLAN_BADGE}>{planLabel(u.plan_name)}</Badge></PanelHead>
          <div className="flex items-baseline justify-between">
            <span className="text-sm">{tr("已含额度")}</span>
            <span className="text-sm tabular-nums">{u.used_credits.toLocaleString()} / {u.included_credits.toLocaleString()} credits</span>
          </div>
          <Progress aria-label={tr("已含额度")} value={Math.min(100, pct)} className={cn(exhausted ? "[&_[data-slot=progress-indicator]]:bg-destructive" : pct >= 80 ? "[&_[data-slot=progress-indicator]]:bg-warning" : "[&_[data-slot=progress-indicator]]:bg-info-border")} />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">{tr("已用 {0}% · {1}重置", [pct, day(u.period_end)])}{u.pricing_pending ? ` · ${tr("{0} 次运行正在计价", [u.pricing_pending])}` : ""}</p>
            <Button variant="secondary" className={SETTING_BUTTON} onClick={() => openSettings("plan")}>{tr("更换套餐")}</Button>
          </div>
          {exhausted && <p className="text-xs text-destructive">{tr("本期额度已用完。请升级套餐，或等到下个计费周期再提交任务。")}</p>}
          {almostOut && <p className="text-xs text-warning">{tr("本期额度即将用完。")}</p>}
      </Panel>
      <div className="flex flex-col gap-6">
        <Part title={tr("本期每日用量")} note={tr("今日消耗 {0} 额度", [(u.daily[u.daily.length - 1]?.credits ?? 0).toLocaleString()])}>
          <DailyChart days={days} />
        </Part>
        {u.by_model.length > 0 && <Part title={tr("按模型分解")} note={top ? `${named(top.model)} ${Math.round(top.share)}%` : undefined} className="py-1.5">
          <ModelBreakdown rows={u.by_model.map((m) => ({ id: m.model, label: named(m.model), credits: m.credits, share: m.share }))} />
        </Part>}
      </div>
    </div>
  )
}

// Changing plans leaves for Stripe; downgrades return to Plans, other actions return to Usage.
function LivePlan() {
  const { can } = useSession()
  const billingReturn = useBillingReturn()
  const { usage } = billingReturn
  const banner = <BillingReturnBanner state={billingReturn.state} onRetry={billingReturn.retry} onDismiss={billingReturn.dismiss} />
  const plans = useQuery({ queryKey: BILLING_PLANS_KEY, queryFn: () => api<Plans>("/api/billing/plans"), enabled: can("usage:read") })
  const usagePlan = normalizePlan(usage.data?.plan_name)
  const cardsPlan = normalizePlan(plans.data?.plan_name)
  const { refetch: refetchPlans } = plans
  React.useEffect(() => {
    if (usagePlan && cardsPlan && usagePlan !== cardsPlan) void refetchPlans()
  }, [usagePlan, cardsPlan, refetchPlans])
  const currentPlans = usagePlan === cardsPlan ? plans.data : undefined
  const pay = useMutation({
    mutationFn: ({ action, tier }: { action: "checkout" | "portal"; tier?: string; waitForPlan?: boolean; returnToPlans?: boolean }) => api<{ url: string }>(`/api/billing/${action}`, { method: "POST", body: tier ? { tier } : {} }),
    onSuccess: (r, vars) => {
      savePendingBilling({ action: vars.action, fromPlan: usage.data?.plan_name ?? "", targetTier: vars.waitForPlan ? vars.tier : undefined, startedAt: Date.now(), returnTo: vars.returnToPlans ? "plans" : undefined })
      window.location.assign(r.url)
    },
    onError: (e, vars) => {
      const alreadyScheduled = vars.action === "portal" && vars.tier === "free"
        && e instanceof ApiError && e.status === 400 && /already set to be canceled at period end/i.test(e.message)
      toast.error(alreadyScheduled
        ? tr("当前订阅已设为本周期结束时取消，如需调整请点击「管理订阅」。")
        : errorText(e))
    },
  })
  const [downgradeTarget, setDowngradeTarget] = React.useState<PlanTier | null>(null)
  if (!can("usage:read")) return <p className="text-sm text-muted-foreground">{tr("查看用量需要相应权限。")}</p>
  const u = usage.data
  if (!u) return <div className="flex flex-col gap-6">{banner}{usage.error ? <p className="text-sm text-destructive">{errorText(usage.error)}</p> : <div aria-busy="true"><Skeleton className="h-24 w-full" /></div>}</div>
  const billing = !!currentPlans?.billing_enabled && can("billing:write")
  const busy = pay.isPending || billingReturn.confirming
  const startPlanChange = (p: PlanTier) => {
    pay.mutate({
      action: p.action as "checkout" | "portal",
      tier: p.name,
      waitForPlan: p.state === "upgrade",
      returnToPlans: p.state === "downgrade",
    })
  }
  return (
    <div className="flex flex-col gap-6">
      {banner}
      <Panel className={cn(USAGE_CARD, "flex flex-col gap-1")}>
        <PanelHead action={<>
          {billing && currentPlans?.manageable && (
            <Button variant="secondary" className={SETTING_BUTTON} disabled={busy} onClick={() => pay.mutate({ action: "portal" })}>
              {tr("管理订阅")}<ArrowUpRight data-icon="inline-end" />
            </Button>
          )}
        </>}>{planLabel(u.plan_name)}<Badge variant="info" className={PLAN_BADGE}>{tr("当前套餐")}</Badge></PanelHead>
        <p className="text-xs text-muted-foreground tabular-nums">
          {tr("每月 {0} 额度", [u.included_credits.toLocaleString()])}
          {u.period_end && <> · {tr("当前周期至 {0}", [day(u.period_end)])}</>}
        </p>
        {currentPlans?.scheduled_plan && currentPlans.scheduled_effective_at && (
          <p className="text-xs text-muted-foreground">{tr("将于 {0} 切换为 {1}", [day(currentPlans.scheduled_effective_at), planLabel(currentPlans.scheduled_plan)])}</p>
        )}
      </Panel>
      {!currentPlans && (plans.error
        ? <p className="text-sm text-destructive">{errorText(plans.error)}</p>
        : plans.isFetching ? <div aria-busy="true"><Skeleton className="h-24 w-full" /></div>
        : <Button variant="secondary" className={cn("self-start", SETTING_BUTTON)} onClick={() => void refetchPlans()}>{tr("立即重试")}</Button>)}
      {currentPlans && currentPlans.plans.length > 0 && <div className="flex flex-col gap-2">
        <h4 className="flex min-h-6 items-center text-base font-semibold">{tr("全部套餐")}</h4>
        <PlanCards
          plans={currentPlans.plans}
          onPick={billing ? (p) => {
            if (p.state === "downgrade") setDowngradeTarget(p)
            else startPlanChange(p)
          } : undefined}
          disabled={busy}
        />
      </div>}
      {currentPlans && !currentPlans.billing_enabled && (
        <p className="text-xs text-muted-foreground">
          {lang === "zh" ? (
            <>如需更换套餐，请<a className={TEXT_LINK} href="mailto:support@stevinhq.com">联系支持团队</a>。</>
          ) : (
            <><a className={TEXT_LINK} href="mailto:support@stevinhq.com">Contact support</a> to change your plan.</>
          )}
        </p>
      )}
      <DowngradeConfirmDialog
        target={downgradeTarget}
        currentName={u.plan_name}
        currentCredits={u.included_credits.toLocaleString()}
        periodEnd={u.period_end}
        busy={busy}
        onOpenChange={(open) => { if (!open) setDowngradeTarget(null) }}
        onConfirm={(p) => { setDowngradeTarget(null); startPlanChange(p) }}
      />
    </div>
  )
}

function PlanCards({ plans, onPick, disabled }: { plans: PlanTier[]; onPick?: (p: PlanTier) => void; disabled?: boolean }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {plans.map((p) => {
        const meta = describePlan(p, tr)
        const isCurrent = p.state === "current"
        const isUpgrade = p.state === "upgrade"
        return (
          <Panel key={p.name} className={cn(USAGE_CARD, "flex h-full flex-col gap-1.5", isCurrent && "border-info-border/60")}>
            <PanelHead>{planLabel(p.name)}{isCurrent && <Badge variant="info" className={PLAN_BADGE}>{tr("当前套餐")}</Badge>}</PanelHead>
            {meta.priceAmount ? (
              <div className="flex items-baseline gap-1 tabular-nums">
                <span className="text-lg font-semibold text-foreground">{meta.priceAmount}</span>
                {meta.pricePeriod && <span className="text-xs text-muted-foreground">{meta.pricePeriod}</span>}
              </div>
            ) : meta.priceLabel ? (
              <div className="text-base font-semibold text-foreground tabular-nums">{meta.priceLabel}</div>
            ) : null}
            <p className="text-xs font-medium text-foreground/85 tabular-nums">{tr("每月 {0} 额度", [p.credits_h])}</p>
            {meta.tagline && <p className="text-xs text-muted-foreground">{meta.tagline}</p>}
            {onPick && p.action && (
              <div className="mt-auto pt-2">
                <Button
                  className={cn(isUpgrade ? SETTING_PRIMARY_BUTTON : SETTING_BUTTON)}
                  variant={isUpgrade ? "default" : "secondary"}
                  disabled={disabled}
                  onClick={() => onPick(p)}
                >
                  {isUpgrade ? tr("升级") : tr("降级")}
                </Button>
              </div>
            )}
          </Panel>
        )
      })}
    </div>
  )
}

function DowngradeConfirmDialog({
  target,
  currentName,
  currentCredits,
  periodEnd,
  busy,
  onOpenChange,
  onConfirm,
}: {
  target: PlanTier | null
  currentName: string
  currentCredits: string
  periodEnd?: string | null
  busy?: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: (target: PlanTier) => void
}) {
  const targetLabel = target ? planLabel(target.name) : ""
  const currentLabel = planLabel(currentName)
  return (
    <AlertDialog open={!!target} onOpenChange={onOpenChange}>
      <AlertDialogContent className="sm:max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle>{tr("降级到 {0}？", [targetLabel])}</AlertDialogTitle>
          <AlertDialogDescription>
            {tr("请在订阅管理页确认降级。本计费周期结束前，你仍可使用当前套餐的剩余额度。")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {target && (
          <dl className="flex flex-col divide-y divide-border/60 rounded-lg border border-border/80 bg-muted/30 px-3.5 text-sm">
            <div className="flex items-center justify-between gap-4 py-2.5">
              <dt className="text-muted-foreground">{tr("套餐变更")}</dt>
              <dd className="font-medium">{currentLabel} → {targetLabel}</dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-2.5">
              <dt className="text-muted-foreground">{tr("月度额度")}</dt>
              <dd className="font-medium tabular-nums">{currentCredits} → {target.credits_h}</dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-2.5">
              <dt className="text-muted-foreground">{tr("生效时间")}</dt>
              <dd className="font-medium tabular-nums">
                {periodEnd ? tr("{0}（周期结束）", [day(periodEnd)]) : tr("当前计费周期结束后")}
              </dd>
            </div>
          </dl>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>{tr("取消")}</AlertDialogCancel>
          <AlertDialogAction disabled={busy || !target} onClick={() => target && onConfirm(target)}>
            {tr("前往订阅管理")}<ArrowUpRight data-icon="inline-end" />
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

function DemoUsage() {
  // A first login: nothing used yet this period, every day and every model at 0.
  const days = daily
  const models = byModel
  const used = models.reduce((n, m) => n + m.credits, 0)
  const pct = Math.round((used / included) * 100)
  const topModel = models.reduce((top, model) => model.credits > top.credits ? model : top, models[0])
  const topModelShare = used ? Math.round((topModel.credits / used) * 100) : 0
  const todayCredits = days[days.length - 1]?.credits ?? 0
  return (
    <div className="flex flex-col gap-6">
      <Panel className={cn(USAGE_CARD, "flex flex-col gap-3")}>
        <PanelHead action={<span className="text-xs text-muted-foreground">{tr("10月1日 – 10月31日")}</span>}>{tr("本计费周期")}<Badge variant="info" className={PLAN_BADGE}>{tr("Pro 套餐")}</Badge></PanelHead>
          <div className="flex items-baseline justify-between">
            <span className="text-sm">{tr("已含额度")}</span>
            <span className="text-sm tabular-nums">{used.toLocaleString()} / {included.toLocaleString()} credits</span>
          </div>
          <Progress aria-label={tr("已含额度")} value={pct} className="[&_[data-slot=progress-indicator]]:bg-info-border" />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">{tr("已用 {0}% · 11月1日重置", [pct])}</p>
            <Button variant="secondary" className={SETTING_BUTTON} onClick={() => openSettings("plan")}>{tr("更换套餐")}</Button>
          </div>
      </Panel>

      <div className="flex flex-col gap-6">
        <Part title={tr("本期每日用量")} note={tr("今日消耗 {0} 额度", [todayCredits.toLocaleString()])}>
          <DailyChart days={days} />
        </Part>
        <Part title={tr("按模型分解")} note={`${topModel.model} ${topModelShare}%`} className="py-1.5">
          <ModelBreakdown rows={models.map((m) => ({ id: m.model, label: m.model, credits: m.credits, share: used ? (m.credits / used) * 100 : 0 }))} />
        </Part>
      </div>

    </div>
  )
}

function DemoPlan() {
  const [downgradeTarget, setDowngradeTarget] = React.useState<PlanTier | null>(null)
  return (
    <div className="flex flex-col gap-6">
      <Panel className={cn(USAGE_CARD, "flex flex-col gap-1")}>
        <PanelHead action={
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button variant="secondary" className={SETTING_BUTTON}>{tr("管理订阅")}<ArrowUpRight data-icon="inline-end" /></Button>
            <Button className={SETTING_PRIMARY_BUTTON} onClick={() => toast(tr("升级在支付页完成"))}>{tr("升级")}</Button>
          </div>
        }>Pro<Badge variant="info" className={PLAN_BADGE}>{tr("当前套餐")}</Badge></PanelHead>
        <p className="text-xs text-muted-foreground">{tr("每月 {0} 额度", [included.toLocaleString()])}</p>
      </Panel>
      <div className="flex flex-col gap-2">
        <h4 className="flex min-h-6 items-center text-base font-semibold">{tr("全部套餐")}</h4>
        <PlanCards
          plans={demoPlans}
          onPick={(p) => {
            if (p.state === "downgrade") setDowngradeTarget(p)
            else toast(tr("升级在支付页完成"))
          }}
        />
      </div>
      <DowngradeConfirmDialog
        target={downgradeTarget}
        currentName="pro"
        currentCredits={included.toLocaleString()}
        onOpenChange={(open) => { if (!open) setDowngradeTarget(null) }}
        onConfirm={() => { setDowngradeTarget(null); toast(tr("降级在订阅管理页完成")) }}
      />
    </div>
  )
}
