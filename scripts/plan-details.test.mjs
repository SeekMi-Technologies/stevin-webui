import { test } from "node:test"
import assert from "node:assert/strict"
import { describePlan } from "../src/lib/plan-details.ts"

test("describePlan provides defaults for Free, Pro, and Max tiers", () => {
  const free = describePlan({ name: "free", credits_h: "1,000", state: "downgrade", action: "portal" })
  assert.equal(free.isFree, true)
  assert.equal(free.priceLabel, "免费")
  assert.equal(free.leadIn, "包含：")
  assert.ok(free.features.length >= 3)

  const pro = describePlan({ name: "pro", credits_h: "10,000", state: "current", action: "" })
  assert.equal(pro.isFree, false)
  assert.equal(pro.priceLabel, null)
  assert.equal(pro.leadIn, "包含 Free 全部功能，并增加：")
  assert.ok(pro.features.length >= 3)

  const max = describePlan({ name: "max", credits_h: "100,000", state: "upgrade", action: "portal" })
  assert.equal(max.isFree, false)
  assert.equal(max.priceLabel, null)
  assert.equal(max.leadIn, "包含 Pro 全部功能，并增加：")
  assert.ok(max.features.length >= 3)
})

test("describePlan prefers backend price_h, tagline, and features when provided", () => {
  const custom = describePlan({
    name: "pro",
    credits_h: "10,000",
    price_h: "$20/month",
    tagline: "Custom tagline",
    features: ["Feature A", "Feature B"],
    state: "upgrade",
    action: "checkout",
  })
  assert.equal(custom.priceLabel, "$20/month")
  assert.equal(custom.tagline, "Custom tagline")
  assert.equal(custom.leadIn, "包含：")
  assert.deepEqual(custom.features, ["Feature A", "Feature B"])
})

test("describePlan handles unknown tiers gracefully without throwing", () => {
  const unknown = describePlan({ name: "ultra", credits_h: "500,000", state: "upgrade", action: "portal" })
  assert.equal(unknown.isFree, false)
  assert.equal(unknown.priceLabel, null)
  assert.equal(unknown.tagline, "")
  assert.deepEqual(unknown.features, [])
})
