import test from "node:test"
import assert from "node:assert/strict"
import { classifyAuditAction, exportAuditCsv, humanizeModelId } from "../src/lib/audit-log.ts"

test("classifyAuditAction maps permission, member, model, package, and generic actions", () => {
  assert.equal(classifyAuditAction({ action: "permission.set", permission: "integrations:write" }), "permission")
  assert.equal(classifyAuditAction({ action: "user.role" }), "member")
  assert.equal(classifyAuditAction({ action: "user.invite" }), "member")
  assert.equal(classifyAuditAction({ action: "model.chat" }), "model")
  assert.equal(classifyAuditAction({ action: "pkg_allow.update" }), "package")
  assert.equal(classifyAuditAction({ action: "workspace.banner" }), "setting")
})

test("humanizeModelId formats internal model slugs and deployment defaults cleanly", () => {
  assert.equal(humanizeModelId("deployment-default", "跟随默认"), "跟随默认")
  assert.equal(humanizeModelId("anthropic/claude-sonnet-4-5-20250929"), "Claude Sonnet 4.5")
  assert.equal(humanizeModelId("openai/gpt-5.1-mini"), "GPT-5.1 Mini")
  assert.equal(humanizeModelId("google/gemini-2.5-pro"), "Gemini 2.5 Pro")
  assert.equal(humanizeModelId("custom-internal-model"), "custom-internal-model")
})

test("exportAuditCsv outputs UTF-8 BOM and escapes commas and quotes", () => {
  const csv = exportAuditCsv(
    [
      {
        id: "1",
        category: "permission",
        who: "陈思远",
        what: '修改了 成员 · "连接, 配置"',
        to: "不允许 → 允许",
        at: "2026-12-12 14:30",
        ts: "2026-12-12T06:30:00Z",
      },
    ],
    (c) => (c === "permission" ? "权限" : c)
  )
  assert.ok(csv.startsWith("\uFEFF类型,操作人,时间,操作,变更详情\r\n"))
  assert.ok(csv.includes('权限,陈思远,2026-12-12 14:30,"修改了 成员 · ""连接, 配置""",不允许 → 允许'))
})
