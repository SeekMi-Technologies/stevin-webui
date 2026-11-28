import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import test from "node:test"
import ts from "typescript"

const compile = (source) => {
  const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext } })
  return "data:text/javascript;base64," + Buffer.from(outputText).toString("base64")
}
const zones = await readFile(new URL("../src/lib/timezones.ts", import.meta.url), "utf8")
const zoneModule = compile(zones.replace('import { tr } from "@/i18n"', 'const tr = (key) => key'))
const original = await readFile(new URL("../src/lib/automations.ts", import.meta.url), "utf8")
const lib = await import(compile(original.replace('"@/lib/timezones"', JSON.stringify(zoneModule))))

const tz = "Asia/Shanghai"
const rule = (r) => `DTSTART;TZID=${tz}:19700101T000000\nRRULE:${r}`
const plan = (freq, patch = {}) => ({ freq, every: 1, days: [1], date: 1, time: "09:00", day: "", end: { kind: "never" }, start: "19700101T000000", ...patch })

test("schedule fields build the rule core's editor writes", () => {
  assert.equal(lib.buildRule(plan("daily", { time: "09:30" }), tz), rule("FREQ=DAILY;BYHOUR=9;BYMINUTE=30"))
  assert.equal(lib.buildRule(plan("weekdays", { time: "08:00" }), tz), rule("FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR;BYHOUR=8;BYMINUTE=0"))
  assert.equal(lib.buildRule(plan("weekly", { days: [5, 1], time: "17:05" }), tz), rule("FREQ=WEEKLY;BYDAY=MO,FR;BYHOUR=17;BYMINUTE=5"))
  assert.equal(lib.buildRule(plan("monthly", { date: 15, time: "00:00" }), tz), rule("FREQ=MONTHLY;BYMONTHDAY=15;BYHOUR=0;BYMINUTE=0"))
})

test("an empty or invalid repeat interval cannot serialize as every one period", () => {
  assert.equal(lib.buildRule(plan("daily", { every: NaN }), tz), "")
  assert.equal(lib.buildRule(plan("weekly", { every: 0 }), tz), "")
  assert.equal(lib.buildRule(plan("daily"), tz), rule("FREQ=DAILY;BYHOUR=9;BYMINUTE=0"))
  assert.equal(lib.buildRule(plan("weekdays", { every: NaN }), tz), rule("FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR;BYHOUR=9;BYMINUTE=0"))
})

test("a new count limit takes its start from the final time zone", () => {
  const p = plan("hourly", { time: "00:00", end: { kind: "count", count: 3 }, start: "" })
  const now = new Date("2026-11-27T09:00:20Z")
  const once = { ...p, end: { kind: "count", count: 1 } }
  assert.equal(lib.buildRule(once, "UTC", now), "DTSTART;TZID=UTC:20261127T100000\nRRULE:FREQ=HOURLY;BYMINUTE=0;COUNT=1")
  assert.equal(lib.buildRule(p, "UTC", now), "DTSTART;TZID=UTC:20261127T100000\nRRULE:FREQ=HOURLY;BYMINUTE=0;COUNT=3")
  assert.equal(lib.buildRule(p, tz, now), "DTSTART;TZID=Asia/Shanghai:20261127T180000\nRRULE:FREQ=HOURLY;BYMINUTE=0;COUNT=3")
})

test("adding a count limit keeps the recurrence phase and a saved start round-trips", () => {
  const p = plan("weekly", { every: 2, end: { kind: "count", count: 3 }, start: "" })
  const now = new Date("2026-11-27T09:00:20Z")
  const countedRule = lib.buildRule(p, "UTC", now)
  assert.equal(countedRule, "DTSTART;TZID=UTC:20261130T090000\nRRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=MO;BYHOUR=9;BYMINUTE=0;COUNT=3")
  assert.equal(lib.buildRule(lib.parseRule(countedRule), "UTC", new Date("2026-12-03T09:00:00Z")), countedRule)
})

test("counted monthly rules skip absent dates and hourly rules handle daylight saving", () => {
  const end = { kind: "count", count: 3 }
  assert.match(lib.buildRule(plan("monthly", { date: 31, end, start: "" }), tz, new Date("2027-02-01T00:00:00Z")), /:20270331T090000\n/)
  const p = plan("hourly", { time: "00:30", end, start: "" })
  const zone = "America/New_York"
  assert.match(lib.buildRule(p, zone, new Date("2027-11-07T06:15:00Z")), /:20271107T023000\n/)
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
