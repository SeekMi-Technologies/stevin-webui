import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import test from "node:test"
import ts from "typescript"

const original = await readFile(new URL("../src/lib/trigger-copy.ts", import.meta.url), "utf8")
const source = original
  .replace('import { tr } from "@/i18n"', 'const tr = (s, a = []) => s.split("|")[0].replace(/\\{(\\d)\\}/g, (_, i) => String(a[i]))')
  .replace('import { dayOf } from "@/lib/time"', 'const dayOf = (d) => `${d.getMonth() + 1}月${d.getDate()}日`')
  .replace('import { untilDate } from "@/lib/timezones"', 'const untilDate = (s) => `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`')
assert.notEqual(source, original)

const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext } })
const lib = await import("data:text/javascript;base64," + Buffer.from(outputText).toString("base64"))

const rule = (body, start = "19700101T000000") => `DTSTART;TZID=Asia/Shanghai:${start}\nRRULE:${body}`

test("recurrenceText writes supported schedules as sentences", () => {
  assert.equal(lib.recurrenceText(rule("FREQ=DAILY;BYHOUR=22;BYMINUTE=0;BYSECOND=0")), "每天 22:00")
  assert.equal(lib.recurrenceText(rule("FREQ=DAILY;BYHOUR=9,18;BYMINUTE=30")), "每天 09:30、18:30")
  assert.equal(lib.recurrenceText(rule("FREQ=WEEKLY;INTERVAL=2;BYDAY=MO;BYHOUR=9;BYMINUTE=30")), "每 2 周的周一 09:30")
  assert.equal(lib.recurrenceText(rule("FREQ=WEEKLY;BYDAY=FR,MO;BYHOUR=17;BYMINUTE=5")), "每周一、五 17:05")
  assert.equal(lib.recurrenceText(rule("FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR;BYHOUR=8;BYMINUTE=0")), "工作日 08:00")
  assert.equal(lib.recurrenceText(rule("FREQ=MONTHLY;BYMONTHDAY=1")), "每月 1 日 00:00")
  assert.equal(lib.recurrenceText(rule("FREQ=HOURLY;INTERVAL=4")), "每 4 小时")
  assert.equal(lib.recurrenceText(rule("FREQ=HOURLY;BYMINUTE=15")), "每小时第 15 分")
  assert.equal(lib.recurrenceText(rule("FREQ=DAILY;COUNT=1", "20261205T150000")), "12月5日 15:00，仅一次")
})

test("recurrenceText leaves unsupported or malformed rules unparsed", () => {
  for (const body of [
    "FREQ=DAILY;BYSETPOS=1",
    "FREQ=DAILY;BYHOUR=9;BYHOUR=10",
    "FREQ=YEARLY",
    "FREQ=DAILY;BYSECOND=30",
  ]) assert.equal(lib.recurrenceText(rule(body)), null, body)
})

test("recurrenceText describes finite schedules and their local end dates", () => {
  assert.equal(lib.recurrenceText(rule("FREQ=DAILY;BYHOUR=10;BYMINUTE=0;COUNT=10")), "每天 10:00，共 10 次")
  assert.equal(lib.recurrenceText(rule("FREQ=DAILY;BYHOUR=10;BYMINUTE=0;UNTIL=20261231T155959Z")), "每天 10:00，到 12月31日 为止")
  assert.equal(lib.recurrenceText(rule("FREQ=DAILY;INTERVAL=2;BYHOUR=10;BYMINUTE=0;UNTIL=20261231T155959Z")), "每 2 天 10:00，到 12月31日 为止")
})

test("triggerText writes Base, GitHub, and raw schedule triggers", () => {
  assert.equal(lib.triggerText({ type: "feishu_base", base: "https://example.feishu.cn/base/x", table: "客户线索", watched_field: "状态" }), "「客户线索」的「状态」被填写时")
  assert.equal(lib.triggerText({ type: "github", repo: "owner/stevin-webui", event: "pull_request", action: "opened" }), "stevin-webui 有新 PR 时")
  assert.equal(lib.triggerText({ type: "github", repo: "owner/x", event: "check_run" }), "x 发生 check_run 事件时")
  assert.equal(lib.triggerText({ type: "schedule", rrule: "RRULE:FREQ=YEARLY" }), "FREQ=YEARLY")
})

test("triggerPhrases groups GitHub repos and summaries keep the first phrase", () => {
  const workflows = [
    { type: "github", repo: "org/Hidden_Layer_Internal", event: "workflow_run" },
    { type: "github", repo: "org/hl-ops", event: "workflow_run" },
  ]
  assert.deepEqual(lib.triggerPhrases(workflows), ["Hidden_Layer_Internal、hl-ops 的工作流运行有更新时"])
  const both = [
    { type: "schedule", rrule: rule("FREQ=DAILY;BYHOUR=10;BYMINUTE=0") },
    { type: "github", repo: "owner/x", event: "check_run" },
  ]
  assert.equal(lib.triggersSummary(both), "每天 10:00，另有 1 个条件")
  assert.equal(lib.triggersSummary([]), "")
})
