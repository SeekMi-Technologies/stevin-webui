import assert from "node:assert/strict"
import test from "node:test"

import {
  CHUNK_RELOAD_COOLDOWN_MS,
  CHUNK_RELOAD_KEY,
  chunkResourceFromError,
  clearChunkReloadMarker,
  enterActiveNavigationLoad,
  enterBackgroundPreload,
  isBackgroundPreloadOnly,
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

test("clearing marker for an unrelated chunk does not reset cooldown for a failed chunk", () => {
  const storage = memoryStorage()
  let reloads = 0
  const reload = () => { reloads += 1 }

  assert.equal(
    tryChunkReload({ now: 1_000, online: true, path: "/login", build: "/assets/index-aaa.js", resource: "/assets/skills-111.js", storage, reload }),
    true,
  )
  assert.equal(reloads, 1)

  // Another unrelated page finishes loading under the same build: must NOT clear the failed resource's lock.
  clearChunkReloadMarker({ storage, build: "/assets/index-aaa.js", resource: "/assets/login-222.js" })
  assert.ok(storage.getItem(CHUNK_RELOAD_KEY))

  // Retrying the same failing resource within cooldown is still suppressed.
  assert.equal(
    tryChunkReload({ now: 2_000, online: true, path: "/login", build: "/assets/index-aaa.js", resource: "/assets/skills-111.js", storage, reload }),
    false,
  )
  assert.equal(reloads, 1)

  // Once the failed resource itself succeeds, its marker is cleared.
  clearChunkReloadMarker({ storage, build: "/assets/index-aaa.js", resource: "/assets/skills-111.js" })
  assert.equal(storage.getItem(CHUNK_RELOAD_KEY), null)
})

test("several missing chunks in one build each reload at most once", () => {
  const storage = memoryStorage()
  let reloads = 0
  const attempt = (resource, now, build = "/assets/index-aaa.js") =>
    tryChunkReload({ now, online: true, path: "/", build, resource, storage, reload: () => { reloads += 1 } })

  assert.equal(attempt("/assets/App-1.js", 1_000), true)
  assert.equal(attempt("/assets/session-1.js", 1_001), true)
  assert.equal(attempt("/assets/App-1.js", 2_000), false)
  assert.equal(attempt("/assets/session-1.js", 2_001), false)
  assert.equal(reloads, 2)

  assert.equal(attempt("/assets/App-1.js", 3_000, "/assets/index-bbb.js"), true)
})

test("new build clears stale marker from an older build", () => {
  const storage = memoryStorage()
  const reload = () => {}

  assert.equal(
    tryChunkReload({ now: 1_000, online: true, path: "/", build: "/assets/index-old.js", resource: "/assets/App-old.js", storage, reload }),
    true,
  )
  clearChunkReloadMarker({ storage, build: "/assets/index-new.js", resource: "boot" })
  assert.equal(storage.getItem(CHUNK_RELOAD_KEY), null)
})

test("chunkResourceFromError extracts asset path from dynamic import and CSS preload errors", () => {
  assert.equal(
    chunkResourceFromError(new TypeError("Failed to fetch dynamically imported module: https://app.example/assets/skills-abc123.js")),
    "/assets/skills-abc123.js",
  )
  assert.equal(
    chunkResourceFromError(new Error("Unable to preload CSS for assets/index-xyz.css")),
    "/assets/index-xyz.css",
  )
  assert.equal(chunkResourceFromError(new Error("plain error")), undefined)
})

test("isBackgroundPreloadOnly is true only while background preloads run without active navigation", () => {
  assert.equal(isBackgroundPreloadOnly(), false)
  const leaveBg = enterBackgroundPreload()
  assert.equal(isBackgroundPreloadOnly(), true)
  const leaveNav = enterActiveNavigationLoad()
  assert.equal(isBackgroundPreloadOnly(), false)
  leaveNav()
  assert.equal(isBackgroundPreloadOnly(), true)
  leaveBg()
  assert.equal(isBackgroundPreloadOnly(), false)
})
