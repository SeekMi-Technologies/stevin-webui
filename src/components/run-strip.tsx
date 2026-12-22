// 近 30 天 in the automations list: one bar a day, coloured by the worst thing that happened on
// it, with the success rate written beside it. Hovering gives the counts the colours stand for;
// the legend is behind the ? among the list's icons (RunStripHelp).
import { cn } from "@/lib/utils"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { HelpTip } from "@/components/help-tip"
import { tr } from "@/i18n"

export type RunDay = { key: string | number; ok: number; failed: number; skipped: number }

// 99.6% with a failed run in it reads 99%, never 100%.
const percent = (part: number, total: number) => Math.min(Math.round((part / total) * 100), part < total ? 99 : 100)

function runStats(days?: RunDay[], muted = false) {
  const sum = (k: "ok" | "failed" | "skipped") => (days ?? []).reduce((n, d) => n + d[k], 0)
  const failed = sum("failed"), skipped = sum("skipped")
  const total = sum("ok") + failed + skipped
  const rate = total ? percent(sum("ok"), total) : null
  const tone = muted ? "text-muted-foreground" : failed > 0 ? "font-medium text-destructive" : skipped > 0 ? "font-medium text-warning" : "text-muted-foreground"
  return { total, failed, skipped, rate, tone }
}

export function RunRate({ days, muted = false }: { days?: RunDay[]; muted?: boolean }) {
  const { rate, tone } = runStats(days, muted)
  if (rate === null) return null
  return <span className={tone}>{tr("成功率 {0}%", [rate])}</span>
}

export function RunStrip({ days, muted = false }: { days?: RunDay[]; muted?: boolean }) {
  const { total, failed, skipped, rate, tone } = runStats(days, muted)
  if (!days?.length || rate === null) return <span className="text-xs text-muted-foreground">—</span>
  const summary = [
    muted && tr("已停用"),
    tr("近 30 天 {0} 次运行", [total.toLocaleString()]),
    tr("{0} 次失败（{1}%）", [failed.toLocaleString(), Math.round((failed / total) * 1000) / 10]),
    skipped > 0 && tr("{0} 次跳过", [skipped.toLocaleString()]),
  ].filter(Boolean).join(tr("，"))
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div className="flex w-fit items-center gap-2">
          <div role="img" aria-label={summary} className="flex w-32 items-center gap-px">
            {days.map((d) => {
              const ran = d.ok + d.failed + d.skipped > 0
              const tone = muted ? (ran ? "bg-muted-foreground/30" : "bg-muted-foreground/15") : d.failed ? "bg-destructive" : d.skipped ? "bg-chart-3" : d.ok ? "bg-chart-2" : "bg-muted-foreground/15"
              return <span key={d.key} aria-hidden="true" className={cn("h-4 min-w-[3px] flex-1 rounded-[1px]", tone)} />
            })}
          </div>
          <span aria-hidden="true" className={cn("w-9 text-right text-xs tabular-nums", tone)}>{rate}%</span>
        </div>
      </TooltipTrigger>
      <TooltipContent>{summary}</TooltipContent>
    </Tooltip>
  )
}

const LEGEND = [
  { tone: "bg-chart-2", label: tr("全部完成") },
  { tone: "bg-destructive", label: tr("存在失败") },
  { tone: "bg-chart-3", label: tr("存在跳过") },
  { tone: "bg-background/30", label: tr("没有运行") },
]

// What the strip's colours and number mean: an icon among the list's own (the list has no column
// heads to hang it on), shown where the strip is.
export function RunStripHelp() {
  return (
    <HelpTip label={tr("状态条说明")} className="max-sm:hidden" contentClassName="flex-col items-start gap-1.5 py-2">
      <span>{tr("近 30 天")}：{tr("每格代表一天，按当日最差执行状态着色；右侧为成功率。")}</span>
      <span className="flex flex-wrap gap-x-3 gap-y-1">
        {LEGEND.map((l) => <span key={l.tone} className="inline-flex items-center gap-1.5"><span aria-hidden="true" className={cn("size-2.5 rounded-[2px]", l.tone)} />{l.label}</span>)}
      </span>
    </HelpTip>
  )
}
