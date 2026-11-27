import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import test from "node:test"
import ts from "typescript"

const original = await readFile(new URL("../src/lib/automations.ts", import.meta.url), "utf8")
const source = original.replace('import { untilDate, untilUtc } from "@/lib/timezones"', 'const untilDate = () => ""; const untilUtc = () => ""')
assert.notEqual(source, original)
const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext } })
const lib = await import("data:text/javascript;base64," + Buffer.from(outputText).toString("base64"))

const tz = "Asia/Shanghai"
const rule = (r) => `DTSTART;TZID=${tz}:19700101T000000\nRRULE:${r}`
const plan = (freq, patch = {}) => ({ freq, every: 1, days: [1], date: 1, time: "09:00", day: "", end: { kind: "never" }, start: "19700101T000000", ...patch })

test("schedule fields build the rule core's editor writes", () => {
  assert.equal(lib.buildRule(plan("daily", { time: "09:30" }), tz), rule("FREQ=DAILY;BYHOUR=9;BYMINUTE=30"))
  assert.equal(lib.buildRule(plan("weekdays", { time: "08:00" }), tz), rule("FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR;BYHOUR=8;BYMINUTE=0"))
  assert.equal(lib.buildRule(plan("weekly", { days: [5, 1], time: "17:05" }), tz), rule("FREQ=WEEKLY;BYDAY=MO,FR;BYHOUR=17;BYMINUTE=5"))
  assert.equal(lib.buildRule(plan("monthly", { date: 15, time: "00:00" }), tz), rule("FREQ=MONTHLY;BYMONTHDAY=15;BYHOUR=0;BYMINUTE=0"))
})

test("a rule the fields can say round-trips; anything else stays verbatim", () => {
  for (const p of [
    plan("daily", { time: "09:30" }),
    plan("weekdays", { time: "08:00" }),
    plan("weekly", { days: [1, 3], time: "12:00" }),
    plan("monthly", { date: 28, time: "23:59" }),
    plan("once", { day: "2026-12-05", time: "15:00" }),
    plan("hourly", { time: "00:15" }),
  ]) {
    const r = lib.buildRule(p, tz)
    assert.deepEqual(lib.parseRule(r), p)
    assert.equal(lib.buildRule(lib.parseRule(r), tz), r)
  }
  assert.equal(lib.parseRule(rule("FREQ=HOURLY;INTERVAL=2;BYMINUTE=0"))?.freq, "hourly")
  assert.equal(lib.parseRule(rule("FREQ=DAILY;BYHOUR=9;BYMINUTE=0;BYHOUR=10")), null)
  assert.equal(lib.parseRule("RRULE:FREQ=DAILY;BYHOUR=9;BYMINUTE=0"), null) // no zone
  assert.equal(lib.zoneOf(rule("FREQ=DAILY")), tz)
})
