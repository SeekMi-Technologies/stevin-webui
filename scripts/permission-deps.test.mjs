import { test } from "node:test"
import assert from "node:assert/strict"
import { buildRequiresMap, resolvePermissionChange } from "../src/lib/permission-deps.ts"

const sampleRows = () => [
  { id: "integrations:read", label: "查看插件", choices: ["allow", "deny"], v: { member: "deny" } },
  { id: "integrations:write", label: "连接和配置", choices: ["allow", "deny"], v: { member: "deny" } },
  { id: "tasks:read", label: "查看任务", choices: ["none", "own", "all"], v: { member: "none" } },
  { id: "tasks:write", label: "创建和取消任务", choices: ["none", "own", "all"], v: { member: "none" } },
  { id: "tasks:approve", label: "批准待执行的操作", choices: ["none", "own", "all"], v: { member: "none" } },
  { id: "people:read", label: "查看通讯录", choices: ["none", "own", "all"], v: { member: "none" } },
  { id: "users:admin", label: "修改角色和账号", choices: ["allow", "deny"], v: { member: "deny" } },
]

test("enabling a write permission automatically enables its read prerequisite", () => {
  const rows = sampleRows()
  const res = resolvePermissionChange(rows, "member", "integrations:write", "allow")
  assert.deepEqual(res.updates, {
    "integrations:write": "allow",
    "integrations:read": "allow",
  })
  assert.deepEqual(res.autoEnabled, ["integrations:read"])
  assert.deepEqual(res.autoAdjusted, [])
})

test("disabling a read prerequisite cascades to disable dependent write permissions", () => {
  const rows = sampleRows()
  rows[0].v.member = "allow"
  rows[1].v.member = "allow"
  const res = resolvePermissionChange(rows, "member", "integrations:read", "deny")
  assert.deepEqual(res.updates, {
    "integrations:read": "deny",
    "integrations:write": "deny",
  })
  assert.deepEqual(res.autoEnabled, [])
  assert.deepEqual(res.autoAdjusted, ["integrations:write"])
})

test("scoped permissions raise and cap prerequisites and dependents cleanly", () => {
  const rows = sampleRows()
  const raised = resolvePermissionChange(rows, "member", "tasks:write", "all")
  assert.deepEqual(raised.updates, {
    "tasks:write": "all",
    "tasks:read": "all",
  })
  assert.deepEqual(raised.autoEnabled, ["tasks:read"])

  rows[2].v.member = "all"
  rows[3].v.member = "all"
  rows[4].v.member = "all"
  const lowered = resolvePermissionChange(rows, "member", "tasks:read", "own")
  assert.deepEqual(lowered.updates, {
    "tasks:read": "own",
    "tasks:write": "own",
    "tasks:approve": "own",
  })
  assert.deepEqual(lowered.autoAdjusted, ["tasks:write", "tasks:approve"])
})

test("boolean admin permission raises scoped read prerequisite from none to own", () => {
  const rows = sampleRows()
  const res = resolvePermissionChange(rows, "member", "users:admin", "allow")
  assert.deepEqual(res.updates, {
    "users:admin": "allow",
    "people:read": "own",
  })
  assert.deepEqual(res.autoEnabled, ["people:read"])
})

test("buildRequiresMap honors backend requires and ignores missing permissions", () => {
  const rows = [
    { id: "a", label: "A", choices: ["allow", "deny"], v: { member: "deny" } },
    { id: "b", label: "B", choices: ["allow", "deny"], v: { member: "deny" }, requires: ["a", "missing"] },
  ]
  assert.deepEqual(buildRequiresMap(rows), { b: ["a"] })
})
