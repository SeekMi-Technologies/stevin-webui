import assert from "node:assert/strict"
import test from "node:test"

import {
  clearCachedSidebarSessions,
  readCachedSidebarSessions,
  SIDEBAR_SESSIONS_CACHE_KEY,
  writeCachedSidebarSessions,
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
