import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import test from "node:test"
import ts from "typescript"

const source = await readFile(new URL("../src/lib/billing-return.ts", import.meta.url), "utf8")
const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext } })
const { billingReturnRoute, checkoutSessionId, initialBillingReturnState, parseBillingReturn, settleBillingReturn, stripBillingReturnParams, hasPlanChanged, PENDING_TTL_MS } = await import(
  "data:text/javascript;base64," + Buffer.from(outputText).toString("base64"),
)

test("parseBillingReturn recognizes Stripe Checkout success, cancel, and Portal return params", () => {
  const now = 1_700_000_000_000
  const pending = { action: "checkout", fromPlan: "free", targetTier: "pro", startedAt: now - 5_000 }

  assert.deepEqual(parseBillingReturn("?checkout=success&session_id=cs_test_123", pending, now), {
    kind: "checkout_success",
    explicit: true,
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
  assert.equal(hasPlanChanged("free", "pro", "max"), false)
  assert.equal(hasPlanChanged("max", "Max", "max"), false)
})

test("billingReturnRoute sends only a fresh marked downgrade from Usage to Plans", () => {
  const now = 1_700_000_000_000
  const pending = { action: "portal", fromPlan: "max", startedAt: now, returnTo: "plans" }
  assert.equal(billingReturnRoute("settings/usage", pending, now), "settings/plans")
  assert.equal(billingReturnRoute("settings/plans", pending, now), null)
  assert.equal(billingReturnRoute("settings/usage", { action: "portal", fromPlan: "max", startedAt: now }, now), null)
  assert.equal(billingReturnRoute("settings/usage", { ...pending, startedAt: now - PENDING_TTL_MS - 1 }, now), null)
  assert.equal(billingReturnRoute("settings/usage", null, now), null)
  assert.equal(billingReturnRoute("activity", pending, now), null)
})

test("an explicit Checkout signal confirms the target, even after timeout or reload", () => {
  const now = 1_700_000_000_000
  const signal = parseBillingReturn("?checkout=success&session_id=cs_1", { action: "checkout", fromPlan: "pro", targetTier: "max", startedAt: now }, now)
  assert.equal(initialBillingReturnState(signal).status, "confirming")
  for (const status of ["confirming", "timeout"]) {
    const state = { status, signal }
    assert.equal(settleBillingReturn(state, undefined, false), state)
    assert.equal(settleBillingReturn(state, "pro", true), state)
    assert.equal(settleBillingReturn(state, "free", true), state)
    assert.deepEqual(settleBillingReturn(state, "Max", false), { status: "confirmed", plan: "Max" })
  }
})

test("marker-only targeted returns stay silent until fresh usage confirms the target", () => {
  const now = 1_700_000_000_000
  const cases = [
    { action: "portal", fromPlan: "pro", targetTier: "max", unchanged: "pro", target: "max" },
    { action: "checkout", fromPlan: "free", targetTier: "pro", unchanged: "free", target: "pro" },
  ]
  for (const pending of cases) {
    const state = initialBillingReturnState(parseBillingReturn("", { ...pending, startedAt: now }, now))
    assert.equal(state.status, "refreshing")
    assert.equal(settleBillingReturn(state, pending.unchanged, false), state)
    assert.equal(settleBillingReturn(state, pending.unchanged, true), state)
    assert.deepEqual(settleBillingReturn(state, pending.target, true), { status: "confirmed", plan: pending.target })
  }
})

test("a downgrade portal return refreshes silently and only reports a fresh plan change", () => {
  const now = 1_700_000_000_000
  const pending = { action: "portal", fromPlan: "max", startedAt: now }
  for (const search of ["", "?portal=return"]) {
    const state = initialBillingReturnState(parseBillingReturn(search, pending, now))
    assert.equal(state.status, "refreshing")
    assert.equal(settleBillingReturn(state, "pro", false), state)
    assert.deepEqual(settleBillingReturn(state, "max", true), { status: "idle" })
    assert.deepEqual(settleBillingReturn(state, undefined, true), { status: "idle" })
    assert.deepEqual(settleBillingReturn(state, "pro", true), { status: "confirmed", plan: "pro" })
  }
})

test("explicit Checkout results do not enter the silent Portal refresh", () => {
  assert.equal(initialBillingReturnState(parseBillingReturn("?checkout=success&session_id=cs_1", null)).status, "confirming")
  assert.equal(initialBillingReturnState(parseBillingReturn("?checkout=cancel", null)).status, "canceled")
})

test("all usage observers preserve Checkout session IDs on billing routes only", () => {
  const search = "?checkout=success&session_id=cs_test_123"
  for (const path of ["/usage", "/settings/usage", "/settings/plans"]) {
    assert.equal(checkoutSessionId(path, search), "cs_test_123")
    assert.equal(checkoutSessionId(path, "?checkout=cancel&session_id=cs_test_123"), undefined)
    assert.equal(checkoutSessionId(path, stripBillingReturnParams(`/usage${search}`).slice("/usage".length)), undefined)
  }
  assert.equal(checkoutSessionId("/activity", search), undefined)
})
