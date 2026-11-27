import { DAY_LABEL, scheduleText } from "@/data"
import { tr } from "@/i18n"
import { dayOf } from "@/lib/time"

const RULE_DAY = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"]
const twoDigits = (n: number) => String(n).padStart(2, "0")

function ruleParts(body: string): Record<string, string> | null {
  const parts: Record<string, string> = {}
  for (const bit of body.split(";")) {
    const eq = bit.indexOf("=")
    if (eq <= 0) return null
    const key = bit.slice(0, eq).trim().toUpperCase()
    if (!key || parts[key] !== undefined) return null
    parts[key] = bit.slice(eq + 1).trim()
  }
  return parts
}

function oneNumber(value: string | undefined): number | null | undefined {
  if (value === undefined) return undefined
  return /^\d+$/.test(value) ? Number(value) : null
}

function dtstartFacts(rrule: string) {
  const line = rrule.split(/\r?\n/).find((l) => l.startsWith("DTSTART"))
  const m = line?.match(/:(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})/)
  if (!m) return null
  const date = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
  return {
    year: Number(m[1]),
    month: Number(m[2]),
    day: Number(m[3]),
    weekday: date.getUTCDay() === 0 ? 7 : date.getUTCDay(),
    hour: Number(m[4]),
    minute: Number(m[5]),
    second: Number(m[6]),
  }
}

// The list/detail sentence for any simple RRULE, unlike parseRule's exact round trip for
// the editor. Anything whose meaning this does not cover returns null, and the caller shows
// the stored rule rather than guessing.
export function recurrenceText(rrule: string): string | null {
  const lines = rrule.split(/\r?\n/)
  const ruleLines = lines.filter((l) => l.startsWith("RRULE:"))
  const body = ruleLines.length === 1 ? ruleLines[0].slice("RRULE:".length).trim() : rrule.trim()
  if (!body || body.includes("RRULE:")) return null
  const parts = ruleParts(body)
  if (!parts) return null
  const known = new Set(["FREQ", "INTERVAL", "COUNT", "BYSECOND", "BYMINUTE", "BYHOUR", "BYDAY", "BYMONTHDAY"])
  if (Object.keys(parts).some((k) => !known.has(k))) return null

  const freq = parts.FREQ
  const intervalPart = oneNumber(parts.INTERVAL)
  if (intervalPart === null) return null
  const interval = intervalPart ?? 1
  if (!freq || interval < 1) return null
  const dt = dtstartFacts(rrule)
  const hourPart = oneNumber(parts.BYHOUR)
  const minutePart = oneNumber(parts.BYMINUTE)
  const secondPart = oneNumber(parts.BYSECOND)
  if (hourPart === null || minutePart === null || secondPart === null) return null
  const hour = hourPart ?? dt?.hour ?? 0
  const minute = minutePart ?? dt?.minute ?? 0
  const second = secondPart ?? dt?.second ?? 0
  if (hour > 23 || minute > 59 || second !== 0) return null
  const time = `${twoDigits(hour)}:${twoDigits(minute)}`
  const schedule = { days: [1], date: 1, time }

  if (parts.COUNT !== undefined) {
    if (parts.COUNT !== "1" || freq !== "DAILY" || Object.keys(parts).length !== 2 || !dt) return null
    return tr("仅一次 · {0} {1}", [dayOf(new Date(dt.year, dt.month - 1, dt.day, hour, minute), false), time])
  }

  if (freq === "DAILY" && !parts.BYDAY && !parts.BYMONTHDAY) {
    return interval === 1 ? scheduleText({ ...schedule, freq: "daily" }) : tr("每 {0} 天 {1}", [interval, time])
  }

  if (freq === "WEEKLY" && !parts.BYMONTHDAY) {
    let days: number[]
    if (parts.BYDAY === undefined) {
      if (!dt) return null
      days = [dt.weekday]
    } else {
      const codes = parts.BYDAY.split(",").filter(Boolean)
      if (!codes.length || codes.some((d) => !RULE_DAY.includes(d))) return null
      days = codes.map((d) => RULE_DAY.indexOf(d) + 1)
    }
    days = [...new Set(days)].sort((a, b) => a - b)
    const isWeekdays = days.join(",") === "1,2,3,4,5"
    if (interval === 1) return scheduleText({ ...schedule, freq: isWeekdays ? "weekdays" : "weekly", days })
    return tr("每 {0} 周的{1} {2}", [interval, days.map((d) => DAY_LABEL[d - 1]).join(tr("、")), time])
  }

  if (freq === "MONTHLY" && !parts.BYDAY) {
    const values = parts.BYMONTHDAY === undefined ? [dt?.day ?? 1] : parts.BYMONTHDAY.split(",").map((v) => oneNumber(v))
    if (values.some((v) => v === null || v === undefined || v < 1 || v > 31)) return null
    const dates = [...new Set(values as number[])].sort((a, b) => a - b)
    const dateText = dates.map(String).join(tr("、"))
    if (interval === 1) return dates.length === 1 ? scheduleText({ ...schedule, freq: "monthly", date: dates[0] }) : tr("每月 {0} 日 {1}", [dateText, time])
    return tr("每 {0} 个月的 {1} 日 {2}", [interval, dateText, time])
  }

  if (freq === "HOURLY" && !parts.BYDAY && !parts.BYMONTHDAY && parts.BYHOUR === undefined) {
    if (interval === 1) return minute === 0 ? tr("每小时") : tr("每小时第 {0} 分", [minute])
    return minute === 0 ? tr("每 {0} 小时", [interval]) : tr("每 {0} 小时的第 {1} 分", [interval, minute])
  }

  return null
}

// GitHub's event ids as the person reads them. Unknown future events stay as core wrote them.
export function githubEventLabel(event: string): string {
  const labels: Record<string, string> = {
    workflow_run: tr("CI 运行结束"),
    pull_request: tr("有新的 PR"),
    push: tr("有新的提交"),
    issues: tr("有新的 Issue"),
    issue_comment: tr("有新的 Issue 评论"),
    release: tr("有新的发布"),
    pull_request_review: tr("有新的 PR 评审"),
    pull_request_review_comment: tr("有新的 PR 评审评论"),
    check_run: tr("检查运行结束"),
  }
  return labels[event] ?? event
}

