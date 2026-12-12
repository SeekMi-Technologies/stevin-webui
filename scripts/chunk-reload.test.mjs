import assert from "node:assert/strict"
import test from "node:test"

import {
  CHUNK_RELOAD_COOLDOWN_MS,
  CHUNK_RELOAD_KEY,
  clearChunkReloadMarker,
  isChunkLoadError,
  tryChunkReload,
} from "../src/lib/chunk-reload.ts"

function memoryStorage() {
  const map = new Map()
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => { map.set(key, String(value)) },
    removeItem: (key) => { map.delete(key) },
  }
}

test("detects browser dynamic-import and Vite preload errors", () => {
  assert.equal(isChunkLoadError(new TypeError("Failed to fetch dynamically imported module: https://app/assets/x.js")), true)
  assert.equal(isChunkLoadError(new Error("error loading dynamically imported module")), true)
  assert.equal(isChunkLoadError(new TypeError("Importing a module script failed.")), true)
  assert.equal(isChunkLoadError(new Error("Unable to preload CSS for assets/index.css")), true)
  assert.equal(isChunkLoadError({ name: "ChunkLoadError", message: "Loading chunk 12 failed." }), true)
  assert.equal(isChunkLoadError(new Error("Cannot read properties of undefined")), false)
  assert.equal(isChunkLoadError(null), false)
})

test("reloads once per path and suppresses loops within the cooldown window", () => {
  const storage = memoryStorage()
  let reloads = 0
  const reload = () => { reloads += 1 }

  assert.equal(tryChunkReload({ now: 1_000, online: true, path: "/automations", storage, reload }), true)
  assert.equal(reloads, 1)

  // Same path within cooldown: do not loop.
  assert.equal(tryChunkReload({ now: 1_000 + CHUNK_RELOAD_COOLDOWN_MS - 1, online: true, path: "/automations", storage, reload }), false)
  assert.equal(reloads, 1)

  // Different path or after cooldown: allowed again.
  assert.equal(tryChunkReload({ now: 1_000 + CHUNK_RELOAD_COOLDOWN_MS, online: true, path: "/automations", storage, reload }), true)
  assert.equal(reloads, 2)
})

test("never reloads when offline or when storage is unavailable", () => {
  const storage = memoryStorage()
  let reloads = 0
  const reload = () => { reloads += 1 }

  assert.equal(tryChunkReload({ now: 1_000, online: false, path: "/library", storage, reload }), false)
  assert.equal(tryChunkReload({ now: 1_000, online: true, path: "/library", storage: null, reload }), false)
  assert.equal(reloads, 0)
})

test("clearChunkReloadMarker resets cooldown after a clean load", () => {
  const storage = memoryStorage()
  let reloads = 0
  const reload = () => { reloads += 1 }

  assert.equal(tryChunkReload({ now: 1_000, online: true, path: "/people", storage, reload }), true)
  assert.ok(storage.getItem(CHUNK_RELOAD_KEY))
  clearChunkReloadMarker(storage)
  assert.equal(storage.getItem(CHUNK_RELOAD_KEY), null)
  assert.equal(tryChunkReload({ now: 2_000, online: true, path: "/people", storage, reload }), true)
  assert.equal(reloads, 2)
})
