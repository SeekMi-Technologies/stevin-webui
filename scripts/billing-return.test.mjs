import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import test from "node:test"
import ts from "typescript"

const source = await readFile(new URL("../src/lib/billing-return.ts", import.meta.url), "utf8")
const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext } })
const { parseBillingReturn, stripBillingReturnParams, hasPlanChanged, PENDING_TTL_MS } = await import(
  "data:text/javascript;base64," + Buffer.from(outputText).toString("base64"),
)

test("parseBillingReturn recognizes Stripe Checkout success, cancel, and Portal return params", () => {
  const now = 1_700_000_000_000
  const pending = { action: "checkout", fromPlan: "free", targetTier: "pro", startedAt: now - 5_000 }

  assert.deepEqual(parseBillingReturn("?checkout=success&session_id=cs_test_123", pending, now), {
    kind: "checkout_success",
    sessionId: "cs_test_123",
    fromPlan: "free",
    targetTier: "pro",
  })
  assert.deepEqual(parseBillingReturn("?checkout=cancel", pending, now), { kind: "checkout_cancel" })
  assert.deepEqual(parseBillingReturn("?canceled=1", pending, now), { kind: "checkout_cancel" })
  assert.deepEqual(parseBillingReturn("?portal=return", { action: "portal", fromPlan: "pro", targetTier: "max", startedAt: now - 5_000 }, now), {
    kind: "portal_return",
    fromPlan: "pro",
    targetTier: "max",
  })
})

test("parseBillingReturn falls back to a fresh pending marker and ignores expired ones", () => {
  const now = 1_700_000_000_000
  assert.deepEqual(parseBillingReturn("", { action: "checkout", fromPlan: "free", targetTier: "pro", startedAt: now - 10_000 }, now), {
    kind: "checkout_success",
    fromPlan: "free",
    targetTier: "pro",
  })
  assert.equal(parseBillingReturn("", { action: "checkout", fromPlan: "free", targetTier: "pro", startedAt: now - PENDING_TTL_MS - 1 }, now), null)
  assert.equal(parseBillingReturn("", null, now), null)
})

test("stripBillingReturnParams removes only billing return parameters", () => {
  assert.equal(stripBillingReturnParams("/usage?checkout=success&session_id=cs_123"), "/usage")
  assert.equal(stripBillingReturnParams("/settings/plans?portal=return&foo=bar#top"), "/settings/plans?foo=bar#top")
  assert.equal(stripBillingReturnParams("/settings/plans?foo=bar"), "/settings/plans?foo=bar")
})

test("hasPlanChanged detects confirmed upgrades and ignores unchanged plans", () => {
  assert.equal(hasPlanChanged("free", "Pro", "pro"), true)
  assert.equal(hasPlanChanged("free", "max"), true)
  assert.equal(hasPlanChanged("free", "free", "pro"), false)
  assert.equal(hasPlanChanged(undefined, "free"), false)
})
