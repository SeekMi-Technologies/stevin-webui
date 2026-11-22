import { ArrowUpRight, ChevronRight } from "lucide-react"
import type React from "react"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { cn } from "@/lib/utils"
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { Progress } from "@/components/ui/progress"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { byModel, daily, demoPlans } from "@/data"
import { lang, tr } from "@/i18n"
import { toast } from "sonner"
import { useMutation, useQuery } from "@tanstack/react-query"
import { api, errorText } from "@/lib/api"
import { useUsage, type Plans, planLabel } from "@/lib/billing"
import { openSettings } from "@/lib/settings-route"
import type { Account } from "@/lib/account"
import { useSession } from "@/session"
import { Skeleton } from "@/components/ui/skeleton"

const config = { credits: { label: "Credits", color: "var(--chart-1)" } } satisfies ChartConfig
const included = 10000

// A folding card, as the skill and MCP pages' groups: a 48-tall grey row (⌄, the title, a note
// at the right), the whole row the trigger; folded until opened.
function Fold({ title, note, className, defaultOpen, children }: { title: string; note?: string; className?: string; defaultOpen?: boolean; children: React.ReactNode }) {
  return (
    <Collapsible asChild defaultOpen={defaultOpen}>
      <Card className="gap-0 py-0">
        <CollapsibleTrigger className="group/fold flex h-12 w-full items-center gap-2 bg-muted/30 px-4 text-left text-sm font-medium hover:bg-muted/60 data-[state=open]:border-b">
          <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-data-[state=open]/fold:rotate-90" />
          {title}
          {note && <span className="ml-auto text-xs font-normal text-muted-foreground tabular-nums dark:text-text-secondary">{note}</span>}
        </CollapsibleTrigger>
        <CollapsibleContent><CardContent className={cn("py-4", className)}>{children}</CardContent></CollapsibleContent>
      </Card>
    </Collapsible>
  )
}

// One bar a day, as the automations' charts: credits are counted per day, so nothing is drawn
// between two days. Dates are M/D in both languages, evenly spaced from the first day.
function DailyChart({ days }: { days: { date: string; credits: number }[] }) {
  return (
    <ChartContainer config={config} className="aspect-auto h-52 w-full">
      <BarChart data={days} margin={{ left: 0, right: 4 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="date" tickLine={false} axisLine={false} minTickGap={16} interval="equidistantPreserveStart" />
        <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={40} />
        <ChartTooltip cursor={false} content={<ChartTooltipContent />} />
        <Bar isAnimationActive={false} dataKey="credits" fill="var(--color-credits)" radius={[2, 2, 0, 0]} maxBarSize={18} />
      </BarChart>
    </ChartContainer>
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

const day = (iso: string, year = false) => new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString(lang === "en" ? "en-US" : "zh-CN", { month: "short", day: "numeric", ...(year ? { year: "numeric" } : {}) })

// Core's period: what is used of what is included, each day, each model.
function LiveUsage() {
  const { can } = useSession()
  const usage = useUsage()
  // Core bills by model id; the names people know are in the account's model list (shared with
  // the settings sections, and empty below models:write, where the id is all there is).
  const account = useQuery({ queryKey: ["account"], queryFn: () => api<Account>("/api/account") })
  const named = (id: string) => account.data?.models.choices.find((c) => c.id === id)?.display_name ?? id
  if (!can("usage:read")) return <p className="text-sm text-muted-foreground">{tr("查看用量需要相应权限。")}</p>
  if (usage.error) return <p className="text-sm text-destructive">{errorText(usage.error)}</p>
  const u = usage.data
  if (!u) return (
    <div role="status" aria-busy="true" aria-label={tr("加载中")} className="flex flex-col gap-8">
      <div className="flex flex-col gap-3"><Skeleton className="h-4 w-24" /><Skeleton className="h-7 w-40" /><Skeleton className="h-2 w-full rounded-full" /><Skeleton className="h-3 w-56" /></div>
      <div className="flex flex-col gap-3"><Skeleton className="h-4 w-24" /><Skeleton className="h-40 w-full rounded-xl" /></div>
      <div className="flex flex-col gap-3">{[0, 1, 2].map((i) => <div key={i} className="flex items-center justify-between gap-4"><Skeleton className="h-3.5 w-40" /><Skeleton className="h-3.5 w-16" /></div>)}</div>
    </div>
  )
  const pct = Math.round(u.percent)
  const days = u.daily.map((d) => ({ date: `${+d.date.slice(5, 7)}/${+d.date.slice(8, 10)}`, credits: d.credits }))
  const top = u.by_model[0]
  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">{tr("本计费周期")}<Badge variant="info">{planLabel(u.plan_name)}</Badge></CardTitle>
          <CardAction className="text-xs text-muted-foreground">{day(u.period_start)} – {day(u.period_end)}</CardAction>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between">
            <span className="text-sm">{tr("已含额度")}</span>
            <span className="text-sm tabular-nums">{u.used_credits.toLocaleString()} / {u.included_credits.toLocaleString()} credits</span>
          </div>
          <Progress aria-label={tr("已含额度")} value={Math.min(100, pct)} className={cn(pct >= 100 ? "[&_[data-slot=progress-indicator]]:bg-destructive" : pct >= 80 ? "[&_[data-slot=progress-indicator]]:bg-warning" : "[&_[data-slot=progress-indicator]]:bg-info-border")} />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">{tr("已用 {0}% · {1}重置", [pct, day(u.period_end)])}{u.pricing_pending ? ` · ${tr("{0} 次运行正在计价", [u.pricing_pending])}` : ""}</p>
            <Button variant="outline" size="sm" onClick={() => openSettings("plan")}>{tr("更换套餐")}</Button>
          </div>
          {pct >= 100 && <p className="text-xs text-destructive">{tr("本期额度已用完，新的任务会被拒绝，直到升级或下个周期。")}</p>}
        </CardContent>
      </Card>
      <div className="flex flex-col gap-6">
        <Fold title={tr("本期每日用量")} note={tr("今日 {0} credits", [(u.daily[u.daily.length - 1]?.credits ?? 0).toLocaleString()])} defaultOpen>
          <DailyChart days={days} />
        </Fold>
        {u.by_model.length > 0 && <Fold title={tr("按模型分解")} note={top ? `${named(top.model)} ${Math.round(top.share)}%` : undefined} className="flex flex-col gap-4" defaultOpen>
          {u.by_model.map((m) => (
            <div key={m.model} className="flex flex-col gap-1.5">
              <div className="flex justify-between text-sm">
                <span>{named(m.model)}</span>
                <span className="text-muted-foreground tabular-nums">{m.credits.toLocaleString()} · {Math.round(m.share)}%</span>
              </div>
              <Progress aria-label={tr("模型 {0} 用量占比", [named(m.model)])} value={m.share} className="h-1.5 [&_[data-slot=progress-indicator]]:bg-chart-1" />
            </div>
          ))}
        </Fold>}
      </div>
    </div>
  )
}

// Changing plans leaves for Stripe and returns to /usage.
function LivePlan() {
  const { can } = useSession()
  const usage = useUsage()
  const plans = useQuery({ queryKey: ["billing", "plans"], queryFn: () => api<Plans>("/api/billing/plans"), enabled: can("usage:read") })
  const pay = useMutation({
    mutationFn: ({ action, tier }: { action: "checkout" | "portal"; tier?: string }) => api<{ url: string }>(`/api/billing/${action}`, { method: "POST", body: tier ? { tier } : {} }),
    onSuccess: (r) => window.location.assign(r.url),
    onError: (e) => toast.error(errorText(e)),
  })
  if (!can("usage:read")) return <p className="text-sm text-muted-foreground">{tr("查看用量需要相应权限。")}</p>
  if (usage.error) return <p className="text-sm text-destructive">{errorText(usage.error)}</p>
  if (plans.error) return <p className="text-sm text-destructive">{errorText(plans.error)}</p>
  const u = usage.data
  if (!u || plans.isLoading) return <div aria-busy="true"><Skeleton className="h-24 w-full" /></div>
  const billing = !!plans.data?.billing_enabled && can("billing:write")
  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">{planLabel(u.plan_name)}<Badge variant="secondary">{tr("当前套餐")}</Badge></CardTitle>
          <CardAction>
            {billing && plans.data?.manageable && <Button variant="outline" size="sm" disabled={pay.isPending} onClick={() => pay.mutate({ action: "portal" })}>{tr("管理订阅")}<ArrowUpRight data-icon="inline-end" /></Button>}
          </CardAction>
        </CardHeader>
        <CardContent><p className="text-sm text-muted-foreground">{tr("每月 {0} credits", [u.included_credits.toLocaleString()])}</p></CardContent>
      </Card>
      {plans.data && plans.data.plans.length > 0 && <div className="flex flex-col gap-3">
        <h3 className="text-sm font-medium">{tr("全部套餐")}</h3>
        <PlanCards
          plans={plans.data.plans}
          onPick={billing ? (p) => pay.mutate({ action: p.action as "checkout" | "portal", tier: p.name }) : undefined}
          disabled={pay.isPending}
        />
      </div>}
      {plans.data && !plans.data.billing_enabled && <p className="text-xs text-muted-foreground">{tr("这个工作区没有接入在线支付；更换套餐请联系我们。")}</p>}
    </div>
  )
}

function PlanCards({ plans, onPick, disabled }: { plans: Plans["plans"]; onPick?: (p: Plans["plans"][number]) => void; disabled?: boolean }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {plans.map((p) => (
        <Card key={p.name} className={cn("gap-3", p.state === "current" && "ring-2 ring-info-border")}>
          <CardHeader><CardTitle className="flex items-center gap-2">{planLabel(p.name)}{p.state === "current" && <Badge variant="secondary">{tr("当前套餐")}</Badge>}</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-3">
            <span className="text-sm text-muted-foreground tabular-nums">{tr("每月 {0} credits", [p.credits_h])}</span>
            {onPick && p.action && <Button size="sm" variant={p.state === "upgrade" ? "default" : "outline"} disabled={disabled} onClick={() => onPick(p)}>{p.state === "upgrade" ? tr("升级") : tr("降级")}</Button>}
          </CardContent>
        </Card>
      ))}
    </div>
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
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">{tr("本计费周期")}<Badge variant="info">{tr("Pro 套餐")}</Badge></CardTitle>
          <CardAction className="text-xs text-muted-foreground">
            {tr("2026年10月1日 – 10月31日")}
          </CardAction>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between">
            <span className="text-sm">{tr("已含额度")}</span>
            <span className="text-sm tabular-nums">{used.toLocaleString()} / {included.toLocaleString()} credits</span>
          </div>
          <Progress aria-label={tr("已含额度")} value={pct} className="[&_[data-slot=progress-indicator]]:bg-info-border" />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">{tr("已用 {0}% · 11月1日重置", [pct])}</p>
            <Button variant="outline" size="sm" onClick={() => openSettings("plan")}>{tr("更换套餐")}</Button>
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-col gap-6">
        <Fold title={tr("本期每日用量")} note={tr("今日 {0} credits", [todayCredits.toLocaleString()])} defaultOpen>
          <DailyChart days={days} />
        </Fold>
        <Fold title={tr("按模型分解")} note={`${topModel.model} ${topModelShare}%`} className="flex flex-col gap-4" defaultOpen>
            {models.map((m) => {
              const share = used ? Math.round((m.credits / used) * 100) : 0
              return (
                <div key={m.model} className="flex flex-col gap-1.5">
                  <div className="flex justify-between text-sm">
                    <span className="font-mono text-xs">{m.model}</span>
                    <span className="text-muted-foreground tabular-nums">{m.credits.toLocaleString()} · {share}%</span>
                  </div>
                  <Progress aria-label={tr("模型 {0} 用量占比", [m.model])} value={share} className="h-1.5 [&_[data-slot=progress-indicator]]:bg-chart-1" />
                </div>
              )
            })}
        </Fold>
      </div>

    </div>
  )
}

function DemoPlan() {
  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">Pro<Badge variant="secondary">{tr("当前套餐")}</Badge></CardTitle>
          <CardAction>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="outline" size="sm">{tr("管理订阅")}<ArrowUpRight data-icon="inline-end" /></Button>
                </TooltipTrigger>
                <TooltipContent>{tr("支付方式、账单、取消订阅")}</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button size="sm" onClick={() => toast(tr("升级在支付页完成"))}>{tr("升级")}</Button>
                </TooltipTrigger>
                <TooltipContent>{tr("升级后立即生效，账单日不变。")}</TooltipContent>
              </Tooltip>
            </div>
          </CardAction>
        </CardHeader>
        <CardContent><p className="text-sm text-muted-foreground">{tr("每月 {0} credits", [included.toLocaleString()])}</p></CardContent>
      </Card>
      <div className="flex flex-col gap-3">
        <h3 className="text-sm font-medium">{tr("全部套餐")}</h3>
        <PlanCards plans={demoPlans} onPick={() => toast(tr("升级在支付页完成"))} />
      </div>
    </div>
  )
}
