import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import test from "node:test"
import ts from "typescript"

const source = await readFile(new URL("../src/lib/automations.ts", import.meta.url), "utf8")
const testableSource = source.replace('import { tr } from "@/i18n"', 'const tr = (key: string) => key')
const { outputText } = ts.transpileModule(testableSource, { compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext } })
const lib = await import("data:text/javascript;base64," + Buffer.from(outputText).toString("base64"))

test("demo automations omit removed MCPs from new choices and keep saved choices removable", () => {
  const linear = { id: "linear", name: "Linear", connected: true }
  const installed = [linear]
  const options = (selected) => lib.demoAutomationTools([], installed, [linear], selected)
  assert.deepEqual(options([]), [{ id: "mcp:linear", name: "Linear", available: true }])
  installed.splice(0, 1)
  assert.deepEqual(options([]), [])
  assert.deepEqual(options(["mcp:linear"]), [{ id: "mcp:linear", name: "Linear", available: false }])
  assert.deepEqual(options([]), [])
})

const tz = "Asia/Shanghai"
const rule = (r) => `DTSTART;TZID=${tz}:19700101T000000\nRRULE:${r}`

test("GitHub triggers use the core's events and fall back only on older cores", () => {
  assert.deepEqual(lib.githubTriggerEvents(["pull_request"]), ["pull_request"])
  assert.deepEqual(lib.githubTriggerEvents([]), [])
  assert.ok(lib.githubTriggerEvents().includes("issues"))
})

test("schedule fields build the rule core's editor writes", () => {
  assert.equal(lib.buildRule({ freq: "daily", days: [], date: 1, time: "09:30" }, tz), rule("FREQ=DAILY;BYHOUR=9;BYMINUTE=30"))
  assert.equal(lib.buildRule({ freq: "weekdays", days: [], date: 1, time: "08:00" }, tz), rule("FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR;BYHOUR=8;BYMINUTE=0"))
  assert.equal(lib.buildRule({ freq: "weekly", days: [5, 1], date: 1, time: "17:05" }, tz), rule("FREQ=WEEKLY;BYDAY=MO,FR;BYHOUR=17;BYMINUTE=5"))
  assert.equal(lib.buildRule({ freq: "monthly", days: [], date: 15, time: "00:00" }, tz), rule("FREQ=MONTHLY;BYMONTHDAY=15;BYHOUR=0;BYMINUTE=0"))
})

test("a rule the fields can say round-trips; anything else stays verbatim", () => {
  for (const s of [
    { freq: "daily", days: [1], date: 1, time: "09:30" },
    { freq: "weekdays", days: [1], date: 1, time: "08:00" },
    { freq: "weekly", days: [1, 3], date: 1, time: "12:00" },
    { freq: "monthly", days: [1], date: 28, time: "23:59" },
  ]) assert.deepEqual(lib.parseRule(lib.buildRule(s, tz)), s)
  assert.equal(lib.parseRule(rule("FREQ=HOURLY;INTERVAL=2")), null)
  assert.equal(lib.parseRule(rule("FREQ=DAILY;COUNT=1")), null)
  assert.equal(lib.parseRule(rule("FREQ=DAILY;BYHOUR=9;BYMINUTE=0;BYHOUR=10")), null)
  assert.equal(lib.parseRule("RRULE:FREQ=DAILY;BYHOUR=9;BYMINUTE=0"), null) // no zone
  assert.equal(lib.zoneOf(rule("FREQ=DAILY")), tz)
})

test("nextRun finds the next matching wall-clock time in its time zone", () => {
  const schedule = (freq, time = "09:00", extra = {}) => ({ freq, days: [], date: 1, time, ...extra })
  assert.equal(lib.nextRun(schedule("weekdays"), tz, new Date("2026-12-25T02:00:00Z")).toISOString(), "2026-12-28T01:00:00.000Z")
  assert.equal(lib.nextRun(schedule("daily"), tz, new Date("2026-12-25T00:00:00Z")).toISOString(), "2026-12-25T01:00:00.000Z")
  assert.equal(lib.nextRun(schedule("daily"), tz, new Date("2026-12-25T02:00:00Z")).toISOString(), "2026-12-26T01:00:00.000Z")
  assert.equal(lib.nextRun(schedule("monthly", "09:00", { date: 31 }), tz, new Date("2027-02-01T00:00:00Z")).toISOString(), "2027-03-31T01:00:00.000Z")
  assert.equal(lib.nextRun(schedule("daily"), "America/Los_Angeles", new Date("2027-03-13T18:00:00Z")).toISOString(), "2027-03-14T16:00:00.000Z")
  assert.equal(lib.nextRun(schedule("daily", "02:30"), "America/Los_Angeles", new Date("2027-03-14T08:00:00Z")).toISOString(), "2027-03-14T10:30:00.000Z")
  assert.equal(lib.nextRun(schedule("daily", "02:30"), "America/Los_Angeles", new Date("2027-03-14T09:45:00Z")).toISOString(), "2027-03-14T10:30:00.000Z")
  assert.equal(lib.nextRun(schedule("daily", "01:30"), "America/Los_Angeles", new Date("2027-11-07T07:00:00Z")).toISOString(), "2027-11-07T08:30:00.000Z")
  assert.equal(lib.nextRun(schedule("weekly"), tz, new Date("2026-12-25T02:00:00Z")), null)
})

test("readableGoal replaces Slack addresses only in displayed text", () => {
  const sample = "Destination conversation: slack:T0CEVA9UKS4:C0CTLJECPRD (#bots).\n\nDeliver a new top-level message to `slack:T0CEVA9UKS4:C0CTLJECPRD`."
  assert.equal(lib.readableGoal(sample), "Destination conversation: Slack #bots.\n\nDeliver a new top-level message to Slack #bots.")
  assert.equal(lib.readableGoal("slack:T0CEVA9UKS4:C0CTLJECPRD"), "Slack 频道")
  assert.equal(lib.readableGoal("Send to slack:T0CEVA9UKS4:U123ABC", () => "Lin"), "Send to Lin")
  assert.equal(lib.readableGoal("Send to slack:T0CEVA9UKS4:U123ABC"), "Send to Slack 成员")
  assert.equal(lib.readableGoal("No Slack address here."), "No Slack address here.")
})
