import { Check, ExternalLink } from "lucide-react"
import { Area, AreaChart, CartesianGrid, XAxis } from "recharts"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { Progress } from "@/components/ui/progress"
import { cn } from "@/lib/utils"
import { byModel, daily, plans } from "@/data"

const config = { credits: { label: "Credits", color: "var(--chart-1)" } } satisfies ChartConfig
const used = byModel.reduce((n, m) => n + m.credits, 0)
const included = 10000

export function UsagePage() {
  const pct = Math.round((used / included) * 100)
  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>本计费周期</CardTitle>
          <CardDescription>2026年10月1日 – 10月31日</CardDescription>
          <CardAction><Badge variant="secondary">Pro 套餐</Badge></CardAction>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between">
            <span className="text-sm text-muted-foreground">已含额度</span>
            <span className="text-2xl font-semibold tabular-nums">{used.toLocaleString()} <span className="text-sm font-normal text-muted-foreground">/ {included.toLocaleString()} credits</span></span>
          </div>
          <Progress value={pct} />
          <p className="text-xs text-muted-foreground">已用 {pct}% · 11月1日重置</p>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader><CardTitle>本期每日用量</CardTitle></CardHeader>
          <CardContent>
            <ChartContainer config={config} className="aspect-auto h-48 w-full">
              <AreaChart data={daily} margin={{ left: 4, right: 4 }}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="date" tickLine={false} axisLine={false} minTickGap={24} />
                <ChartTooltip content={<ChartTooltipContent indicator="line" />} />
                <Area isAnimationActive={false} dataKey="credits" type="monotone" fill="var(--color-credits)" fillOpacity={0.2} stroke="var(--color-credits)" strokeWidth={2} />
              </AreaChart>
            </ChartContainer>
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>按模型分解</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-4">
            {byModel.map((m) => {
              const share = Math.round((m.credits / used) * 100)
              return (
                <div key={m.model} className="flex flex-col gap-1.5">
                  <div className="flex justify-between text-sm">
                    <span className="font-mono text-xs">{m.model}</span>
                    <span className="text-muted-foreground tabular-nums">{m.credits.toLocaleString()} · {share}%</span>
                  </div>
                  <Progress value={share} />
                </div>
              )
            })}
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-col gap-1">
        <h2 className="text-sm font-semibold">套餐</h2>
        <p className="text-sm text-muted-foreground">每个工作区一个订阅 · 随时可取消</p>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {plans.map((p) => (
          <Card key={p.name} className={cn(p.state === "current" && "ring-2 ring-primary")}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">{p.name}{p.state === "current" && <Badge>当前</Badge>}</CardTitle>
              <CardDescription>{p.tag}</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div><span className="text-3xl font-semibold tabular-nums">{p.credits}</span> <span className="text-sm text-muted-foreground">credits 每月</span></div>
              <ul className="flex flex-col gap-2 text-sm">
                {p.bullets.map((b) => <li key={b} className="flex gap-2"><Check className="size-4 text-success" />{b}</li>)}
              </ul>
            </CardContent>
            <CardFooter className="mt-auto flex-col items-stretch gap-1.5">
              {p.state === "current" ? <Button variant="outline" disabled>当前套餐</Button> : p.state === "upgrade" ? <Button>升级到 {p.name}</Button> : <Button variant="outline">降级到 {p.name}</Button>}
              <span className="text-center text-xs text-muted-foreground">{p.state === "upgrade" ? "按剩余天数补差价 · 立即生效" : p.state === "downgrade" ? "本账期结束后生效" : " "}</span>
            </CardFooter>
          </Card>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">
        价格在支付页显示 · 升级不改账单日。支付方式、账单、取消订阅——
        <Button variant="link" className="h-auto px-1">管理订阅<ExternalLink data-icon="inline-end" /></Button>
      </p>
    </div>
  )
}
