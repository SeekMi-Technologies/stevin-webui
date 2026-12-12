import { test } from "node:test"
import assert from "node:assert/strict"
import { describePlan } from "../src/lib/plan-details.ts"

test("describePlan provides concise tagline and free label for standard tiers", () => {
  const free = describePlan({ name: "free", credits_h: "1,000", state: "downgrade", action: "portal" })
  assert.equal(free.isFree, true)
  assert.equal(free.priceLabel, "免费")
  assert.equal(free.tagline, "用真实工作试用助手")

  const pro = describePlan({ name: "pro", credits_h: "10,000", state: "current", action: "" })
  assert.equal(pro.isFree, false)
  assert.equal(pro.priceLabel, null)
  assert.equal(pro.tagline, "适合认真干活的团队")

  const max = describePlan({ name: "max", credits_h: "100,000", state: "upgrade", action: "portal" })
  assert.equal(max.isFree, false)
  assert.equal(max.priceLabel, null)
  assert.equal(max.tagline, "适合重度依赖它的团队")
})

test("describePlan prefers backend price_h and tagline when provided", () => {
  const custom = describePlan({
    name: "pro",
    credits_h: "10,000",
    price_h: "$20/month",
    tagline: "Custom tagline",
    state: "upgrade",
    action: "checkout",
  })
  assert.equal(custom.priceLabel, "$20/month")
  assert.equal(custom.tagline, "Custom tagline")
})

test("describePlan handles unknown tiers gracefully", () => {
  const unknown = describePlan({ name: "ultra", credits_h: "500,000", state: "upgrade", action: "portal" })
  assert.equal(unknown.isFree, false)
  assert.equal(unknown.priceLabel, null)
  assert.equal(unknown.tagline, "")
})
