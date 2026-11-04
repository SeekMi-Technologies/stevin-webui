import { ExternalLink } from "lucide-react"
import { Area, AreaChart, CartesianGrid, XAxis } from "recharts"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { Progress } from "@/components/ui/progress"
import { byModel, daily } from "@/data"
import { useDemo } from "@/demo"
import { tr } from "@/i18n"

const config = { credits: { label: "Credits", color: "var(--chart-1)" } } satisfies ChartConfig
const included = 10000

export function UsagePage() {
  // A first login: nothing used yet this period, every day and every model at 0.
  const { fresh } = useDemo()
  const days = fresh ? daily.map((d) => ({ ...d, credits: 0 })) : daily
  const models = fresh ? byModel.map((m) => ({ ...m, credits: 0 })) : byModel
  const used = models.reduce((n, m) => n + m.credits, 0)
  const pct = Math.round((used / included) * 100)
  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">{tr("本计费周期")}<Badge variant="info">{tr("Pro 套餐")}</Badge></CardTitle>
          <CardAction className="flex h-5.5 items-center text-sm text-text-secondary">{tr("2026年10月1日 – 10月31日")}</CardAction>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between">
            <span className="text-sm">{tr("已含额度")}</span>
            <span className="text-sm tabular-nums">{used.toLocaleString()} / {included.toLocaleString()} credits</span>
          </div>
          <Progress value={pct} className="[&_[data-slot=progress-indicator]]:bg-info-border" />
          <p className="text-xs text-muted-foreground">{tr("已用 {0}% · 11月1日重置", [pct])}</p>
        </CardContent>
      </Card>

      {/* One card per row (the daily chart, then the models), each the full width. */}
      <div className="flex flex-col gap-6">
        <Card>
          <CardHeader><CardTitle>{tr("本期每日用量")}</CardTitle></CardHeader>
          <CardContent>
            <ChartContainer config={config} className="aspect-auto h-48 w-full">
              <AreaChart data={days} margin={{ left: 4, right: 4 }}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="date" tickLine={false} axisLine={false} minTickGap={24} />
                <ChartTooltip content={<ChartTooltipContent indicator="line" />} />
                <Area isAnimationActive={false} dataKey="credits" type="monotone" fill="var(--color-credits)" fillOpacity={0.2} stroke="var(--color-credits)" strokeWidth={2} />
              </AreaChart>
            </ChartContainer>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>{tr("按模型分解")}</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-4">
            {models.map((m) => {
              const share = used ? Math.round((m.credits / used) * 100) : 0
              return (
                <div key={m.model} className="flex flex-col gap-1.5">
                  <div className="flex justify-between text-sm">
                    <span className="font-mono text-xs">{m.model}</span>
                    <span className="text-muted-foreground tabular-nums">{m.credits.toLocaleString()} · {share}%</span>
                  </div>
                  <Progress value={share} className="h-1.5 [&_[data-slot=progress-indicator]]:bg-chart-1" />
                </div>
              )
            })}
          </CardContent>
        </Card>
      </div>

      <p className="text-sm text-muted-foreground">
        {tr("价格在支付页显示 · 升级不改账单日。支付方式、账单、取消订阅——")}
        <Button variant="link" className="h-auto px-1">{tr("管理订阅")}<ExternalLink data-icon="inline-end" /></Button>
      </p>
    </div>
  )
}
