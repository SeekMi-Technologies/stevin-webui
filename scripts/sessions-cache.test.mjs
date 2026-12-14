import assert from "node:assert/strict"
import test from "node:test"

import {
  clearCachedSidebarSessions,
  readCachedSidebarSessions,
  SIDEBAR_SESSIONS_CACHE_KEY,
  writeCachedSidebarSessions,
  writeCachedSidebarSessionsIfFresh,
} from "../src/lib/sessions-cache.ts"

function memoryStorage() {
  const map = new Map()
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => { map.set(key, String(value)) },
    removeItem: (key) => { map.delete(key) },
  }
}

const SAMPLE = {
  sessions: [
    { session_id: "s1", kind: "dm", title: "Weekly sync", first_at: "2026-12-12T10:00:00Z", last_at: "2026-12-12T11:00:00Z", message_count: 4 },
  ],
  next_before_id: null,
}

test("round-trips cached sidebar sessions for matching user and logout generation", () => {
  const storage = memoryStorage()
  writeCachedSidebarSessions("user-1", "gen-1", SAMPLE, storage)
  assert.deepEqual(readCachedSidebarSessions("user-1", "gen-1", storage), SAMPLE)
})

test("isolates cache by userId and invalidates on logout generation change", () => {
  const storage = memoryStorage()
  writeCachedSidebarSessions("user-1", "gen-1", SAMPLE, storage)
  assert.equal(readCachedSidebarSessions("user-2", "gen-1", storage), undefined)
  assert.equal(readCachedSidebarSessions("user-1", "gen-2", storage), undefined)
  assert.equal(readCachedSidebarSessions("", "gen-1", storage), undefined)
})

test("ignores malformed payloads and clears cleanly", () => {
  const storage = memoryStorage()
  storage.setItem(SIDEBAR_SESSIONS_CACHE_KEY, "{bad-json")
  assert.equal(readCachedSidebarSessions("user-1", "gen-1", storage), undefined)
  writeCachedSidebarSessions("user-1", "gen-1", SAMPLE, storage)
  clearCachedSidebarSessions(storage)
  assert.equal(readCachedSidebarSessions("user-1", "gen-1", storage), undefined)
})

test("writeCachedSidebarSessionsIfFresh discards stale responses after logout or account switch", () => {
  const storage = memoryStorage()
  let currentGen = "gen-1"
  let activeUser = "user-A"
  let signingOut = false

  // User A's request returns after logout & User B login.
  currentGen = "gen-2"
  activeUser = "user-B"
  assert.equal(
    writeCachedSidebarSessionsIfFresh("user-A", "gen-1", () => currentGen, () => activeUser, () => signingOut, SAMPLE, storage),
    false,
  )
  assert.equal(storage.getItem(SIDEBAR_SESSIONS_CACHE_KEY), null)

  // Even under same generation, if active user switched, discard old user's response.
  assert.equal(
    writeCachedSidebarSessionsIfFresh("user-A", "gen-2", () => currentGen, () => activeUser, () => signingOut, SAMPLE, storage),
    false,
  )
  assert.equal(storage.getItem(SIDEBAR_SESSIONS_CACHE_KEY), null)

  // Fresh response for active User B under current generation is written.
  assert.equal(
    writeCachedSidebarSessionsIfFresh("user-B", "gen-2", () => currentGen, () => activeUser, () => signingOut, SAMPLE, storage),
    true,
  )
  assert.deepEqual(readCachedSidebarSessions("user-B", "gen-2", storage), SAMPLE)
})
