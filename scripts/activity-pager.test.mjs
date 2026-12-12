import { test } from "node:test"
import assert from "node:assert/strict"
import { activityPagerLabel } from "../src/lib/activity-pager.ts"

test("activityPagerLabel keeps the concise default pagination copy", () => {
  assert.equal(
    activityPagerLabel({ page: 1, visibleRows: 10, pageRuns: 60, totalRuns: 94, searching: false }),
    "第 1 页，共 94 条"
  )
  assert.equal(
    activityPagerLabel({ page: 2, visibleRows: 8, pageRuns: 24, searching: false }),
    "第 2 页"
  )
})

test("activityPagerLabel reports visible folded rows while searching", () => {
  assert.equal(
    activityPagerLabel({ page: 1, visibleRows: 4, pageRuns: 15, totalRuns: 94, searching: true }),
    "这一页有 4 行匹配（含 15 次运行）"
  )
  assert.equal(
    activityPagerLabel({ page: 1, visibleRows: 4, pageRuns: 4, totalRuns: 94, searching: true }),
    "这一页有 4 条匹配"
  )
})
