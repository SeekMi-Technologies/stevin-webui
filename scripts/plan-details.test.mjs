import { test } from "node:test"
import assert from "node:assert/strict"
import { describePlan } from "../src/lib/plan-details.ts"

test("describePlan provides official prices and concise taglines for Free, Pro, and Max", () => {
  const free = describePlan({ name: "free", credits_h: "1,000", state: "downgrade", action: "portal" })
  assert.equal(free.isFree, true)
  assert.equal(free.priceAmount, "$0")
  assert.equal(free.pricePeriod, "/ 月")
  assert.equal(free.tagline, "用真实工作试用助手")

  const pro = describePlan({ name: "pro", credits_h: "10,000", state: "current", action: "" })
  assert.equal(pro.isFree, false)
  assert.equal(pro.priceAmount, "$20")
  assert.equal(pro.pricePeriod, "/ 月")
  assert.equal(pro.tagline, "适合认真干活的团队")

  const max = describePlan({ name: "max", credits_h: "100,000", state: "upgrade", action: "portal" })
  assert.equal(max.isFree, false)
  assert.equal(max.priceAmount, "$100")
  assert.equal(max.pricePeriod, "/ 月")
  assert.equal(max.tagline, "适合重度依赖它的团队")
})

test("describePlan prefers backend price_h and tagline when provided", () => {
  const custom = describePlan({
    name: "pro",
    credits_h: "10,000",
    price_h: "$25 / month",
    tagline: "Custom tagline",
    state: "upgrade",
    action: "checkout",
  })
  assert.equal(custom.priceAmount, null)
  assert.equal(custom.priceLabel, "$25 / month")
  assert.equal(custom.tagline, "Custom tagline")
})

test("describePlan handles unknown tiers gracefully", () => {
  const unknown = describePlan({ name: "ultra", credits_h: "500,000", state: "upgrade", action: "portal" })
  assert.equal(unknown.isFree, false)
  assert.equal(unknown.priceAmount, null)
  assert.equal(unknown.priceLabel, null)
  assert.equal(unknown.tagline, "")
})
