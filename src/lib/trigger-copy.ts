import { tr } from "@/i18n"
import { dayOf } from "@/lib/time"
import { untilLocal } from "@/lib/timezones"
import type { CoreTrigger } from "@/lib/automations"

const RULE_KEYS = new Set(["FREQ", "INTERVAL", "COUNT", "UNTIL", "BYHOUR", "BYMINUTE", "BYSECOND", "BYDAY", "BYMONTHDAY"])
const WEEKDAYS = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"]
const DAY_KEYS = ["一", "二", "三", "四", "五", "六", "日"] as const

type Start = { date: Date; hour: number; minute: number; day: number; weekday: number }

function parseStart(value: string): Start | null {
  const match = /^DTSTART;TZID=[^:;\s]+:(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})$/.exec(value)
  if (!match) return null
  const [year, month, day, hour, minute, second] = match.slice(1).map(Number)
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) return null
  const date = new Date(year, month - 1, day, hour, minute, second)
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day ||
    date.getHours() !== hour || date.getMinutes() !== minute || date.getSeconds() !== second) return null
  return { date, hour, minute, day, weekday: (date.getDay() + 6) % 7 }
}

function parseRule(input: string): { parts: Record<string, string>; start: Start | null; zone: string | null } | null {
  const lines = input.trim().split(/\r?\n/)
  let start: Start | null = null
  let zone: string | null = null
  let body: string
  if (lines.length === 1) {
    body = lines[0].startsWith("RRULE:") ? lines[0].slice(6) : lines[0]
  } else if (lines.length === 2) {
    zone = /^DTSTART;TZID=([^:;\s]+):/.exec(lines[0])?.[1] ?? null
    start = parseStart(lines[0])
    if (!start || !zone || !lines[1].startsWith("RRULE:")) return null
    body = lines[1].slice(6)
  } else return null
  if (!body) return null

  const parts: Record<string, string> = {}
  for (const part of body.split(";")) {
    const match = /^([A-Z]+)=([^;=]+)$/.exec(part)
    if (!match || !RULE_KEYS.has(match[1]) || Object.hasOwn(parts, match[1])) return null
    parts[match[1]] = match[2]
  }
  return { parts, start, zone }
}

function numberList(value: string, min: number, max: number, maxItems?: number): number[] | null {
  if (!/^\d+(?:,\d+)*$/.test(value)) return null
  const values = value.split(",").map(Number)
  if ((maxItems !== undefined && values.length > maxItems) || values.some((n) => n < min || n > max || !Number.isSafeInteger(n))) return null
  return values
}

function dayList(value: string): number[] | null {
  if (!/^[A-Z]{2}(?:,[A-Z]{2})*$/.test(value)) return null
  const days = value.split(",").map((day) => WEEKDAYS.indexOf(day))
  if (days.some((day) => day < 0)) return null
  return [...new Set(days)].sort((a, b) => a - b)
}

const two = (n: number) => String(n).padStart(2, "0")
const timeText = (hours: number[], minute: number) =>
  hours.slice().sort((a, b) => a - b).map((hour) => `${two(hour)}:${two(minute)}`).join(tr("、"))
const daysText = (days: number[]) => days.map((day) => tr(DAY_KEYS[day])).join(tr("、"))

export function recurrenceText(rrule: string): string | null {
  const parsed = parseRule(rrule)
  if (!parsed) return null
  const { parts, start, zone } = parsed
  const freq = parts.FREQ
  if (!freq || !["DAILY", "WEEKLY", "MONTHLY", "HOURLY"].includes(freq)) return null

  const counts = parts.COUNT === undefined ? null : numberList(parts.COUNT, 1, Number.MAX_SAFE_INTEGER, 1)
  if (parts.COUNT !== undefined && (!counts || parts.UNTIL !== undefined)) return null
  const count = counts?.[0]
  if (count === 1 && freq === "DAILY") {
    if (!start || Object.keys(parts).some((key) => key !== "FREQ" && key !== "COUNT")) return null
    return tr("{0} {1}，仅一次", [dayOf(start.date, false), `${two(start.hour)}:${two(start.minute)}`])
  }

  const intervals = parts.INTERVAL === undefined ? [1] : numberList(parts.INTERVAL, 1, Number.MAX_SAFE_INTEGER, 1)
  if (!intervals) return null
  const every = intervals[0] ?? 1
  let endText = ""
  if (count !== undefined) endText = tr("，共 {0} 次", [count])
  else if (parts.UNTIL !== undefined) {
    if (!zone) return null
    const local = untilLocal(parts.UNTIL, zone)
    if (!local) return null
    const [date, time] = local.split("T")
    const [year, month, day] = date.split("-").map(Number)
    const localDate = dayOf(new Date(year, month - 1, day), false)
    const cutoff = time === "23:59:59" ? localDate : `${localDate} ${time.endsWith(":00") ? time.slice(0, 5) : time}`
    endText = tr("，到 {0} 为止", [cutoff])
  }

  if (parts.BYSECOND !== undefined) {
    const seconds = numberList(parts.BYSECOND, 0, 59)
    if (!seconds || seconds.length !== 1 || seconds[0] !== 0) return null
  }

  if (freq === "HOURLY" && ["BYHOUR", "BYDAY", "BYMONTHDAY"].some((key) => parts[key] !== undefined)) return null
  if ((freq === "DAILY" || freq === "MONTHLY") && parts.BYDAY !== undefined) return null
  if ((freq === "DAILY" || freq === "WEEKLY") && parts.BYMONTHDAY !== undefined) return null

  const hours = parts.BYHOUR === undefined ? null : numberList(parts.BYHOUR, 0, 23, 4)
  if (parts.BYHOUR !== undefined && !hours) return null
  const minutes = parts.BYMINUTE === undefined ? null : numberList(parts.BYMINUTE, 0, 59)
  if (parts.BYMINUTE !== undefined && (!minutes || minutes.length !== 1)) return null
  const minute = minutes?.[0] ?? start?.minute ?? 0
  const times = timeText(hours ?? [start?.hour ?? 0], minute)

  if (freq === "DAILY") return `${every === 1 ? tr("每天 {0}", [times]) : tr("每 {0} 天 {1}", [every, times])}${endText}`

  if (freq === "WEEKLY") {
    const days = parts.BYDAY === undefined
      ? start ? [start.weekday] : null
      : dayList(parts.BYDAY)
    if (!days) return null
    if (every === 1 && days.length === 5 && days.every((day, i) => day === i)) return `${tr("工作日 {0}", [times])}${endText}`
    return `${every === 1
      ? tr("每周{0} {1}", [daysText(days), times])
      : tr("每 {0} 周的周{1} {2}", [every, daysText(days), times])}${endText}`
  }

  if (freq === "MONTHLY") {
    const days = parts.BYMONTHDAY === undefined
      ? start ? [start.day] : null
      : numberList(parts.BYMONTHDAY, 1, 31)
    if (!days) return null
    const dates = days.slice().sort((a, b) => a - b).join(tr("、"))
    return `${every === 1
      ? tr("每月 {0} 日 {1}", [dates, times])
      : tr("每 {0} 个月的 {1} 日 {2}", [every, dates, times])}${endText}`
  }

  return `${every === 1
    ? minute === 0 ? tr("每小时") : tr("每小时第 {0} 分", [minute])
    : minute === 0 ? tr("每 {0} 小时", [every]) : tr("每 {0} 小时的第 {1} 分", [every, minute])}${endText}`
}

function repoName(value: unknown): string {
  if (typeof value !== "string") return "GitHub"
  return value.trim() || "GitHub"
}

function githubText(repos: string[], event: string, action: string): string {
  const names = repos.join(tr("、")) || "GitHub"
  if (!event) return tr("{0} 有动态时", [names])
  if (event === "workflow_run") {
    if (!action) return tr("{0} 的工作流运行有更新时", [names])
    if (action === "completed") return tr("{0} 的工作流运行完成时", [names])
    if (action === "requested") return tr("{0} 有工作流开始运行时", [names])
  } else if (event === "pull_request") {
    if (!action) return tr("{0} 的 PR 有更新时", [names])
    if (action === "opened") return tr("{0} 有新 PR 时", [names])
    if (action === "closed") return tr("{0} 的 PR 关闭时", [names])
  } else if (event === "push" && !action) {
    return tr("{0} 有新提交时", [names])
  } else if (event === "issues") {
    if (!action) return tr("{0} 的 Issue 有更新时", [names])
    if (action === "opened") return tr("{0} 有新 Issue 时", [names])
  } else if (event === "issue_comment" && !action) {
    return tr("{0} 的 Issue 或 PR 有评论时", [names])
  } else if (event === "release") {
    if (!action) return tr("{0} 的发布有更新时", [names])
    if (action === "published") return tr("{0} 发布新版本时", [names])
  }
  return action
    ? tr("{0} 发生 {1}（{2}）事件时", [names, event, action])
    : tr("{0} 发生 {1} 事件时", [names, event])
}

function githubFields(t: CoreTrigger): { repo: string; event: string; action: string } {
  const data = t as unknown as Record<string, unknown>
  return {
    repo: repoName(data.repo),
    event: typeof data.event === "string" ? data.event.trim() : "",
    action: typeof data.action === "string" ? data.action.trim() : "",
  }
}

export function triggerText(t: CoreTrigger): string {
  const data = t as unknown as Record<string, unknown>
  if (t.type === "schedule") {
    const rrule = typeof data.rrule === "string" ? data.rrule : ""
    return recurrenceText(rrule) ?? (rrule.split("RRULE:").pop() ?? "").trim()
  }
  if (t.type === "feishu_base") {
    const table = typeof data.table === "string" ? data.table.trim() : ""
    const field = typeof data.watched_field === "string" ? data.watched_field.trim() : ""
    if (table && field) return tr("「{0}」的「{1}」被填写时", [table, field])
    if (table) return tr("「{0}」有新记录时", [table])
    return tr("多维表格有新记录时")
  }
  if (t.type === "custom") return tr("收到 Webhook 请求时")
  if (t.type === "github") {
    const { repo, event, action } = githubFields(t)
    return githubText([repo], event, action)
  }
  return t.type
}

export function triggerPhrases(ts: CoreTrigger[]): string[] {
  const phrases: string[] = []
  const groups = new Map<string, { index: number; repos: string[]; event: string; action: string }>()
  for (const t of ts) {
    if (t.type !== "github") {
      phrases.push(triggerText(t))
      continue
    }
    const { repo, event, action } = githubFields(t)
    const key = JSON.stringify([event, action])
    const group = groups.get(key)
    if (!group) {
      groups.set(key, { index: phrases.length, repos: [repo], event, action })
      phrases.push(githubText([repo], event, action))
    } else if (!group.repos.includes(repo)) {
      group.repos.push(repo)
      phrases[group.index] = githubText(group.repos, event, action)
    }
  }
  return phrases
}

export function triggersSummary(ts: CoreTrigger[]): string {
  const phrases = triggerPhrases(ts)
  if (!phrases.length) return ""
  return phrases.length === 1 ? phrases[0] : `${phrases[0]}${tr("，另有 {0} 个条件", [phrases.length - 1])}`
}
