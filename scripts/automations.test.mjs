import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import test from "node:test"
import ts from "typescript"

const source = await readFile(new URL("../src/lib/automations.ts", import.meta.url), "utf8")
const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext } })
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
