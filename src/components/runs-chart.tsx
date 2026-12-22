// How an automation's runs went, by day. In a file of its own so recharts loads only when one is shown.
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts"

import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { tr } from "@/i18n"

const runsConfig = {
  ok: { label: tr("完成|结果"), color: "var(--chart-2)" },
  failed: { label: tr("失败"), color: "var(--destructive)" },
  skipped: { label: tr("跳过|结果"), color: "var(--chart-3)" },
} satisfies ChartConfig

export function RunsChart({ days }: { days: { date: string; ok: number; failed: number; skipped: number }[] }) {
  return (
    <ChartContainer config={runsConfig} className="aspect-auto h-36 w-full">
      <BarChart data={days} margin={{ left: -8, right: 4 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="date" tickLine={false} axisLine={false} minTickGap={24} />
        <YAxis domain={[0, (dataMax: number) => Math.max(2, dataMax)]} allowDecimals={false} tickLine={false} axisLine={false} width={40} />
        <ChartTooltip cursor={false} content={<ChartTooltipContent />} />
        <Bar dataKey="ok" stackId="r" fill="var(--color-ok)" maxBarSize={18} />
        <Bar dataKey="failed" stackId="r" fill="var(--color-failed)" maxBarSize={18} />
        <Bar dataKey="skipped" stackId="r" fill="var(--color-skipped)" radius={[2, 2, 0, 0]} maxBarSize={18} />
        <ChartLegend itemSorter={null} content={<ChartLegendContent />} />
      </BarChart>
    </ChartContainer>
  )
}
