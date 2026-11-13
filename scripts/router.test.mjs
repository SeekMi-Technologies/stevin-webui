import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import test from "node:test"
import ts from "typescript"

const source = await readFile(new URL("../src/lib/router.ts", import.meta.url), "utf8")
const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext } })
const router = await import("data:text/javascript;base64," + Buffer.from(outputText).toString("base64"))

test("paths map to routes, / is activity", () => {
  assert.equal(router.routeOf("/"), "activity")
  assert.equal(router.routeOf("/activity"), "activity")
  assert.equal(router.routeOf("/people"), "people")
  assert.equal(router.routeOf("/mcps/41/"), "mcps/41")
  assert.equal(router.routeOf("/skills/acme/notes/edit"), "skills/acme/notes/edit")
})

test("legacy hash addresses still open their page", () => {
  assert.equal(router.routeOf("/", "#people"), "people")
  assert.equal(router.routeOf("/", "#automations/41"), "automations/41")
  assert.equal(router.routeOf("/automations", "#/41"), "automations/41")
  assert.equal(router.canonicalUrl("/", "", "#integrations/github"), "/integrations/github")
  assert.equal(router.canonicalUrl("/automations", "?x=1", "#/41"), "/automations/41?x=1")
  assert.equal(router.routeOf("/automations", "#/a1b2-c3/edit"), "automations/a1b2-c3/edit")
  assert.equal(router.canonicalUrl("/automations", "", "#/a1b2-c3"), "/automations/a1b2-c3")
  assert.equal(router.routeOf("/people", "#members"), "people")
  assert.equal(router.canonicalUrl("/people", "", "#members"), null)
  assert.equal(router.canonicalUrl("/people", "", ""), null)
})

test("routes map back to paths", () => {
  assert.equal(router.pathOf("activity"), "/")
  assert.equal(router.pathOf("#people"), "/people")
  assert.equal(router.pathOf("automations/new"), "/automations/new")
})

test("core paths are left to the browser", () => {
  for (const p of ["/api/me", "/auth/sso/google/start", "/webhook/wa", "/static/app.js", "/docs", "/openapi.json", "/healthz", "/readyz", "/version", "/mcps/oauth/callback", "/mcps/41/authorize", "/live/manifest.webmanifest"]) {
    assert.ok(router.isCorePath(p), p)
  }
  for (const p of ["/", "/people", "/mcps", "/mcps/41", "/live", "/apis", "/authors", "/login", "/account", "/usage"]) {
    assert.ok(!router.isCorePath(p), p)
  }
})
