import { ChevronRight, ExternalLink } from "lucide-react"
import type React from "react"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { cn } from "@/lib/utils"
import { Area, AreaChart, CartesianGrid, XAxis } from "recharts"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { Progress } from "@/components/ui/progress"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { byModel, daily } from "@/data"
import { useDemo } from "@/demo"
import { tr } from "@/i18n"
import { toast } from "sonner"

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
          {note && <span className="ml-auto text-xs font-normal text-muted-foreground tabular-nums">{note}</span>}
        </CollapsibleTrigger>
        <CollapsibleContent><CardContent className={cn("py-4", className)}>{children}</CardContent></CollapsibleContent>
      </Card>
    </Collapsible>
  )
}

export function UsagePage() {
  // A first login: nothing used yet this period, every day and every model at 0.
  const { fresh } = useDemo()
  const days = fresh ? daily.map((d) => ({ ...d, credits: 0 })) : daily
  const models = fresh ? byModel.map((m) => ({ ...m, credits: 0 })) : byModel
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
            <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="outline" size="sm">{tr("管理订阅")}<ExternalLink data-icon="inline-end" /></Button>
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
          </div>
        </CardContent>
      </Card>

      {/* One card per row (the daily chart, then the models), each the full width. */}
      <div className="flex flex-col gap-6">
        <Fold title={tr("本期每日用量")} note={tr("今日 {0} credits", [todayCredits.toLocaleString()])} defaultOpen>
            <ChartContainer config={config} className="aspect-auto h-48 w-full">
              <AreaChart data={days} margin={{ left: 4, right: 4 }}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="date" tickLine={false} axisLine={false} minTickGap={24} />
                <ChartTooltip content={<ChartTooltipContent indicator="line" />} />
                <Area isAnimationActive={false} dataKey="credits" type="monotone" fill="var(--color-credits)" fillOpacity={0.2} stroke="var(--color-credits)" strokeWidth={2} />
              </AreaChart>
            </ChartContainer>
        </Fold>
        <Fold title={tr("按模型分解")} note={`${topModel.model} ${topModelShare}%`} className="flex flex-col gap-4">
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
