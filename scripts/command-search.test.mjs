import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import test from "node:test"
import ts from "typescript"

const source = await readFile(new URL("../src/lib/command-search.ts", import.meta.url), "utf8")
const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext } })
const { foundRows, isPaletteShortcut, matches, mergeFound } = await import("data:text/javascript;base64," + Buffer.from(outputText).toString("base64"))

const key = (over) => ({ key: "k", metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...over })

test("⌘K and Ctrl+K open the palette outside a field", () => {
  assert.equal(isPaletteShortcut(key({ metaKey: true }), false, false), true)
  assert.equal(isPaletteShortcut(key({ ctrlKey: true, key: "K" }), false, false), true)
  assert.equal(isPaletteShortcut(key({}), false, false), false)
  assert.equal(isPaletteShortcut(key({ metaKey: true, shiftKey: true }), false, false), false)
  assert.equal(isPaletteShortcut(key({ ctrlKey: true, altKey: true }), false, false), false)
  assert.equal(isPaletteShortcut(key({ metaKey: true, key: "j" }), false, false), false)
})

test("a field keeps the keypress, except the open palette's own input", () => {
  assert.equal(isPaletteShortcut(key({ ctrlKey: true }), true, false), false)
  assert.equal(isPaletteShortcut(key({ ctrlKey: true }), true, true), true)
})

test("every typed word must be in the row, any case, CJK included", () => {
  assert.equal(matches("", "anything"), true)
  assert.equal(matches("  ", "anything"), true)
  assert.equal(matches("WEEK report", "Weekly Report", null), true)
  assert.equal(matches("report sales", "Weekly Report"), false)
  assert.equal(matches("report sales", "Weekly Report", "sales team"), true)
  assert.equal(matches("周报", "销售周报汇总"), true)
  assert.equal(matches("月报", "销售周报汇总", undefined), false)
})

test("core's results lead to their pages", () => {
  const rows = foundRows({
    tasks: [{ id: "t 1", title: "Fix", status: "done" }],
    sessions: [{ session_id: "dm:t1:slack:U1", message_id: 42, role: "user", snippet: "hello" }],
    automations: [{ id: "au1", title: "Digest" }],
    library: [{ id: "af_1", kind: "file", title: "", filename: "a.pdf", person_name: "Ann" }],
    people: [{ id: "p1", name: "Ann", role: "member", email: "ann@x.io" }],
    skills: [{ name: "my notes", publisher: "person", blurb: "b", personal: true }],
    mcps: [{ resource_id: "mcp:custom/x", title: "" }],
  })
  assert.deepEqual(rows.map((r) => [r.kind, r.label, r.route, r.search]), [
    ["tasks", "Fix", "activity/t%201", undefined],
    ["sessions", "hello", "sessions/dm%3At1%3Aslack%3AU1", "?msg=42"],
    ["automations", "Digest", "automations/au1", undefined],
    ["library", "a.pdf", "library/af_1", undefined],
    ["people", "Ann", "people", "?q=ann%40x.io"],
    ["skills", "my notes", "skills/person/my%20notes", undefined],
    ["mcps", "mcp:custom/x", "mcps/mcp:custom/x", undefined],
  ])
  assert.deepEqual(foundRows({}), [])
})

test("a record found locally and by core lists once", () => {
  const local = [{ key: "a", kind: "automations", label: "Digest", route: "automations/au1" }]
  const remote = [
    { key: "b", kind: "automations", label: "Digest", route: "automations/au1" },
    { key: "c", kind: "automations", label: "Other", route: "automations/au2" },
  ]
  assert.deepEqual(mergeFound(local, remote).map((r) => r.key), ["a", "c"])
})
