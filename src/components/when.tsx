import { brief, stamp, when, whenExact } from "@/lib/time"
import { lang } from "@/i18n"

// A moment as every list and detail writes it: the time of day only for today, the minute on hover.
// `label` names it there when nothing beside it does (创建时间 10月14日 10:49). `exact` writes the
// minute on every day: a log of what happened (运行记录, 权限的最近改动), where the order within a
// day is the point.
export function When({ value, none = "—", label, exact, dateOnly, className = "tabular-nums" }: { value: string | null | undefined; none?: string; label?: string; exact?: boolean; dateOnly?: boolean; className?: string }) {
  const date = stamp(value)
  if (!date) return <>{none}</>
  const display = exact ? whenExact(value) : dateOnly
    ? date.toLocaleDateString(lang === "en" ? "en-US" : "zh-CN", { month: "short", day: "numeric" })
    : when(value)
  return <time dateTime={date.toISOString()} title={[label, whenExact(value)].filter(Boolean).join(" ")} className={className}>{display}</time>
}

// The same for a time the demo carries as written text.
export function Written({ text, label, exact, className = "tabular-nums" }: { text: string; label?: string; exact?: boolean; className?: string }) {
  return <span title={[label, text].filter(Boolean).join(" ")} className={className}>{exact ? text : brief(text)}</span>
}
