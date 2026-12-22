import assert from "node:assert/strict"
import test from "node:test"

import {
  applyEarlierPage,
  applyLatestPage,
  commitReconciled,
  createMessageWindow,
  reconcileLatestWithGapFill,
} from "../src/lib/session-messages-window.ts"

function rangeMessages(from, to) {
  const out = []
  for (let id = from; id <= to; id += 1) out.push({ id, text: `msg-${id}` })
  return out
}

function makeBackend(totalCount, pageSize = 50) {
  const all = rangeMessages(1, totalCount)
  return (beforeId) => {
    const eligible = beforeId == null ? all : all.filter((m) => m.id < beforeId)
    const slice = eligible.slice(-pageSize)
    const hasEarlier = eligible.length > slice.length
    return {
      messages: slice,
      earlier_before_id: hasEarlier && slice.length > 0 ? slice[0].id : null,
    }
  }
}

test("retains boundary message #51 when 1 new message arrives after loading 1..100", async () => {
  const getInitial = makeBackend(100, 50)
  let win = createMessageWindow()
  // Initial load: 51..100
  win = applyLatestPage(win, getInitial(null)).window
  assert.equal(win.messages[0].id, 51)
  assert.equal(win.earlierCursor, 51)

  // Load earlier: 1..50
  win = applyEarlierPage(win, getInitial(win.earlierCursor))
  assert.equal(win.messages.length, 100)
  assert.equal(win.earlierCursor, null)

  // 1 new message arrives -> latest poll returns 52..101
  const getAfter1 = makeBackend(101, 50)
  let bridgeCalls = 0
  win = await reconcileLatestWithGapFill(win, getAfter1(null), async (cursor) => {
    bridgeCalls += 1
    return getAfter1(cursor)
  })
  assert.equal(bridgeCalls, 0)
  assert.deepEqual(win.messages.map((m) => m.id), rangeMessages(1, 101).map((m) => m.id))
  assert.equal(win.earlierCursor, null)
})

test("bridges cleanly when exactly 50 new messages arrive without duplicating or dropping any", async () => {
  const getInitial = makeBackend(100, 50)
  let win = applyLatestPage(createMessageWindow(), getInitial(null)).window
  win = applyEarlierPage(win, getInitial(win.earlierCursor))

  // 50 new messages arrive -> latest poll returns 101..150 (no overlap with 1..100)
  const getAfter50 = makeBackend(150, 50)
  let bridgeCalls = 0
  win = await reconcileLatestWithGapFill(win, getAfter50(null), async (cursor) => {
    bridgeCalls += 1
    return getAfter50(cursor)
  })
  assert.equal(bridgeCalls, 1)
  assert.deepEqual(win.messages.map((m) => m.id), rangeMessages(1, 150).map((m) => m.id))
  assert.equal(win.earlierCursor, null)
})

test("bridges multi-page gap when >50 new messages arrive and preserves earliest cursor", async () => {
  const getInitial = makeBackend(150, 50)
  // Initial load: 101..150, load 1 earlier page: 51..100 (earlierCursor = 51)
  let win = applyLatestPage(createMessageWindow(), getInitial(null)).window
  win = applyEarlierPage(win, getInitial(win.earlierCursor))
  assert.equal(win.earlierCursor, 51)

  // 120 new messages arrive -> total 270; latest poll returns 221..270
  const getAfter120 = makeBackend(270, 50)
  let bridgeCalls = 0
  win = await reconcileLatestWithGapFill(win, getAfter120(null), async (cursor) => {
    bridgeCalls += 1
    return getAfter120(cursor)
  })
  assert.equal(bridgeCalls, 2)
  assert.deepEqual(win.messages.map((m) => m.id), rangeMessages(51, 270).map((m) => m.id))
  // Earliest cursor must stay at 51 so user can keep paging up to 1..50.
  assert.equal(win.earlierCursor, 51)

  // Continue paging up: loads 1..50
  win = applyEarlierPage(win, getAfter120(win.earlierCursor))
  assert.deepEqual(win.messages.map((m) => m.id), rangeMessages(1, 270).map((m) => m.id))
  assert.equal(win.earlierCursor, null)
})

test("keeps an earlier page loaded while a gap is still being filled", async () => {
  const before = makeBackend(150, 50)
  const after = makeBackend(270, 50)
  const snapshot = applyLatestPage(createMessageWindow(), before(null)).window
  let current = snapshot
  const reconciled = await reconcileLatestWithGapFill(snapshot, after(null), async (cursor) => {
    if (current === snapshot) current = applyEarlierPage(current, before(current.earlierCursor))
    return after(cursor)
  })
  const win = commitReconciled(current, reconciled)
  assert.deepEqual(win.messages.map((m) => m.id), rangeMessages(51, 270).map((m) => m.id))
  assert.equal(win.earlierCursor, 51)
})

test("an empty transcript takes the cursor of the first page with messages", () => {
  const empty = applyLatestPage(createMessageWindow(), { messages: [], earlier_before_id: null }).window
  const reconciled = applyLatestPage(empty, makeBackend(51, 50)(null)).window
  assert.equal(commitReconciled(empty, reconciled).earlierCursor, 2)
})
