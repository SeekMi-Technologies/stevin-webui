import assert from "node:assert/strict"
import test from "node:test"

import {
  clearCachedMe,
  ME_CACHE_KEY,
  readCachedMe,
  writeCachedMe,
  writeCachedMeIfFresh,
} from "../src/lib/me-cache.ts"

function memoryStorage() {
  const map = new Map()
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => { map.set(key, String(value)) },
    removeItem: (key) => { map.delete(key) },
  }
}

const SAMPLE_ME = {
  user: { id: "u1", role: "owner", email: "owner@example.com", name: "Owner", must_change_password: false, timezone: null },
  auth_enabled: true,
  scopes: { "sessions:read": "all" },
  features: { live: true },
  nav: [{ label: "Main", items: [{ id: "sessions", label: "Sessions" }] }],
  plan_name: "pro",
  org_name: "Stevin",
  org_timezone: null,
  default_timezone: "UTC",
  lang: "zh",
  build: "abc",
}

test("round-trips cached /api/me for matching logout generation", () => {
  const storage = memoryStorage()
  writeCachedMe(SAMPLE_ME, "gen-1", storage)
  assert.deepEqual(readCachedMe("gen-1", storage), SAMPLE_ME)
})

test("invalidates cached /api/me when logout generation changes", () => {
  const storage = memoryStorage()
  writeCachedMe(SAMPLE_ME, "gen-1", storage)
  assert.equal(readCachedMe("gen-2", storage), undefined)
})

test("never caches or returns a must_change_password session", () => {
  const storage = memoryStorage()
  writeCachedMe(SAMPLE_ME, "gen-1", storage)
  writeCachedMe({ ...SAMPLE_ME, user: { ...SAMPLE_ME.user, must_change_password: true } }, "gen-1", storage)
  assert.equal(storage.getItem(ME_CACHE_KEY), null)
  assert.equal(readCachedMe("gen-1", storage), undefined)
})

test("ignores malformed or tampered cache payloads", () => {
  const storage = memoryStorage()
  storage.setItem(ME_CACHE_KEY, "{not-json")
  assert.equal(readCachedMe("gen-1", storage), undefined)
  storage.setItem(ME_CACHE_KEY, JSON.stringify({ v: 99, generation: "gen-1", me: SAMPLE_ME }))
  assert.equal(readCachedMe("gen-1", storage), undefined)
  storage.setItem(ME_CACHE_KEY, JSON.stringify({ v: 1, generation: "gen-1", me: { ...SAMPLE_ME, user: { ...SAMPLE_ME.user, must_change_password: true } } }))
  assert.equal(readCachedMe("gen-1", storage), undefined)
})

test("clearCachedMe removes stored snapshot", () => {
  const storage = memoryStorage()
  writeCachedMe(SAMPLE_ME, "gen-1", storage)
  clearCachedMe(storage)
  assert.equal(readCachedMe("gen-1", storage), undefined)
})

test("writeCachedMeIfFresh discards stale /api/me responses after logout generation changes or while signing out", () => {
  const storage = memoryStorage()
  let currentGen = "gen-1"
  let signingOut = false

  // Request started under gen-1, then another tab logged out and rotated generation to gen-2.
  currentGen = "gen-2"
  assert.equal(
    writeCachedMeIfFresh(SAMPLE_ME, "gen-1", () => currentGen, () => signingOut, storage),
    false,
  )
  assert.equal(readCachedMe("gen-2", storage), undefined)
  assert.equal(storage.getItem(ME_CACHE_KEY), null)

  // While signing out in this tab, never write even if generation matches.
  signingOut = true
  assert.equal(
    writeCachedMeIfFresh(SAMPLE_ME, "gen-2", () => currentGen, () => signingOut, storage),
    false,
  )
  assert.equal(storage.getItem(ME_CACHE_KEY), null)

  // Fresh response under matching generation and not signing out is cached normally.
  signingOut = false
  assert.equal(
    writeCachedMeIfFresh(SAMPLE_ME, "gen-2", () => currentGen, () => signingOut, storage),
    true,
  )
  assert.deepEqual(readCachedMe("gen-2", storage), SAMPLE_ME)
})
