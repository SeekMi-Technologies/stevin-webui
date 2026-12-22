import assert from "node:assert/strict"
import test from "node:test"

import { runBoundedQueue, shouldIdlePrefetch } from "../src/lib/prefetch-policy.ts"

test("shouldIdlePrefetch skips offline, Save-Data, and 2g/slow-2g networks", () => {
  assert.equal(shouldIdlePrefetch({ onLine: false }), false)
  assert.equal(shouldIdlePrefetch({ onLine: true, connection: { saveData: true, effectiveType: "4g" } }), false)
  assert.equal(shouldIdlePrefetch({ onLine: true, connection: { effectiveType: "slow-2g" } }), false)
  assert.equal(shouldIdlePrefetch({ onLine: true, connection: { effectiveType: "2g" } }), false)
  assert.equal(shouldIdlePrefetch({ onLine: true, connection: { effectiveType: "3g" } }), true)
  assert.equal(shouldIdlePrefetch({ onLine: true, connection: { effectiveType: "4g" } }), true)
  assert.equal(shouldIdlePrefetch({ onLine: true }), true)
})

test("runBoundedQueue caps concurrent in-flight tasks and completes all tasks", async () => {
  let active = 0
  let maxActive = 0
  const finished = []

  const tasks = Array.from({ length: 6 }, (_, i) => async () => {
    active += 1
    maxActive = Math.max(maxActive, active)
    await new Promise((r) => setTimeout(r, 10))
    finished.push(i)
    active -= 1
  })

  await runBoundedQueue(tasks, 2)
  assert.equal(maxActive, 2)
  assert.equal(finished.length, 6)
})
