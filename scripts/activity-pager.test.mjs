import { test } from "node:test"
import assert from "node:assert/strict"
import { activityPagerLabel } from "../src/lib/activity-pager.ts"

test("activityPagerLabel reconciles folded runs with visible rows and total runs", () => {
  assert.equal(
    activityPagerLabel({ page: 1, visibleRows: 10, pageRuns: 60, totalRuns: 94, searching: false }),
    "第 1 页 · 本页 10 行（含 60 次运行），共 94 次运行"
  )
  assert.equal(
    activityPagerLabel({ page: 2, visibleRows: 8, pageRuns: 24, searching: false }),
    "第 2 页 · 本页 8 行（含 24 次运行）"
  )
})

test("activityPagerLabel stays concise when no runs are folded", () => {
  assert.equal(
    activityPagerLabel({ page: 1, visibleRows: 10, pageRuns: 10, totalRuns: 25, searching: false }),
    "第 1 页 · 本页 10 条，共 25 条"
  )
  assert.equal(
    activityPagerLabel({ page: 1, visibleRows: 6, pageRuns: 6, searching: false }),
    "第 1 页 · 本页 6 条"
  )
})

test("activityPagerLabel reports visible matched rows while searching", () => {
  assert.equal(
    activityPagerLabel({ page: 1, visibleRows: 4, pageRuns: 15, totalRuns: 94, searching: true }),
    "当前页匹配 4 行（含 15 次运行）"
  )
  assert.equal(
    activityPagerLabel({ page: 1, visibleRows: 4, pageRuns: 4, totalRuns: 94, searching: true }),
    "当前页匹配 4 条"
  )
})
