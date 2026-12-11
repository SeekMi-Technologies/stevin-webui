import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import test from "node:test"
import ts from "typescript"

const source = await readFile(new URL("../src/lib/router.ts", import.meta.url), "utf8")
const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext } })
const router = await import("data:text/javascript;base64," + Buffer.from(outputText).toString("base64"))

test("paths map to routes, / is new", () => {
  assert.equal(router.routeOf("/"), "new")
  assert.equal(router.routeOf("/new"), "new")
  assert.equal(router.routeOf("/activity"), "activity")
  assert.equal(router.routeOf("/members"), "people")
  assert.equal(router.routeOf("/people"), "people")
  assert.equal(router.routeOf("/integrations"), "integrations")
  assert.equal(router.routeOf("/skills"), "skills")
  assert.equal(router.routeOf("/mcps"), "mcps")
  assert.equal(router.routeOf("/mcps/41/"), "mcps/41")
  assert.equal(router.routeOf("/skills/acme/notes/edit"), "skills/acme/notes/edit")
  assert.equal(router.routeOf("/plugins", "", "?tab=plugins"), "integrations")
  assert.equal(router.routeOf("/plugins", "", "?tab=skills&details=acme/notes/edit"), "skills/acme/notes/edit")
  assert.equal(router.routeOf("/plugins", "", "?tab=mcps&details=41"), "mcps/41")
  assert.equal(router.routeOf("/plugins", "", ""), "plugins")
  assert.equal(router.routeOf("/plugins", "", "?tab=bogus"), "plugins")
  assert.equal(router.routeOf("/explore", "", "?tab=plugins"), "integrations")
  assert.equal(router.routeOf("/explore", "", "?tab=skills&details=acme/notes/edit"), "skills/acme/notes/edit")
  assert.equal(router.routeOf("/explore", "", "?tab=mcps&details=41"), "mcps/41")
  assert.equal(router.routeOf("/explore", "", ""), "plugins")
  assert.equal(router.routeOf("/explore", "", "?tab=bogus"), "plugins")
  assert.equal(router.routeOf("/customize", "", "?tab=plugins"), "integrations")
  assert.equal(router.routeOf("/customize", "", "?tab=skills&details=acme/notes/edit"), "skills/acme/notes/edit")
  assert.equal(router.routeOf("/customize", "", "?tab=mcps&details=41"), "mcps/41")
  assert.equal(router.routeOf("/customize", "", ""), "plugins")
  assert.equal(router.routeOf("/customize", "", "?tab=bogus"), "plugins")
})

test("legacy hash addresses still open their page", () => {
  assert.equal(router.routeOf("/", "#people"), "people")
  assert.equal(router.routeOf("/", "#automations/41"), "automations/41")
  assert.equal(router.routeOf("/automations", "#/41"), "automations/41")
  assert.equal(router.canonicalUrl("/", "", "#integrations/github"), "/plugins?tab=plugins&details=github")
  assert.equal(router.canonicalUrl("/automations", "?x=1", "#/41"), "/automations/41?x=1")
  assert.equal(router.routeOf("/automations", "#/a1b2-c3/edit"), "automations/a1b2-c3/edit")
  assert.equal(router.canonicalUrl("/automations", "", "#/a1b2-c3"), "/automations/a1b2-c3")
  assert.equal(router.canonicalUrl("/integrations", "?x=1", "#/github"), "/plugins?tab=plugins&details=github&x=1")
  assert.equal(router.routeOf("/people", "#members"), "people")
  assert.equal(router.canonicalUrl("/library", "", "#files"), null)
  assert.equal(router.canonicalUrl("/library", "", ""), null)
})

test("routes map back to paths", () => {
  assert.equal(router.pathOf("new"), "/")
  assert.equal(router.pathOf("activity"), "/activity")
  assert.equal(router.pathOf("#people"), "/members")
  assert.equal(router.pathOf("automations/new"), "/automations/new")
})

test("plugin URLs keep the existing route identity and canonicalize old links", () => {
  assert.equal(router.routeOf("/plugins"), "plugins")
  assert.equal(router.routeOf("/plugins/github"), "integrations/github")
  assert.equal(router.routeOf("/plugins", "#/github"), "integrations/github")
  assert.equal(router.canonicalUrl("/plugins", "?x=1", "#/github"), "/plugins?tab=plugins&details=github&x=1")
  assert.equal(router.pathOf("integrations"), "/plugins?tab=plugins")
  assert.equal(router.pathOf("integrations/github"), "/plugins?tab=plugins&details=github")
  assert.equal(router.urlOf("integrations"), "/plugins?tab=plugins")
  assert.equal(router.urlOf("integrations/github", "?view=available&tab=x"), "/plugins?tab=plugins&details=github&view=available")
  assert.equal(router.urlOf("people", "x=1%20two"), "/members?x=1%20two")
  assert.equal(router.canonicalUrl("/integrations", "", ""), "/plugins?tab=plugins")
  assert.equal(router.canonicalUrl("/integrations/github", "?x=1", "#tools"), "/plugins?tab=plugins&details=github&x=1#tools")
  assert.equal(router.canonicalUrl("/plugins/github", "?x=1", "#tools"), "/plugins?tab=plugins&details=github&x=1#tools")
  assert.equal(router.canonicalUrl("/plugins/github", "?x=1", ""), "/plugins?tab=plugins&details=github&x=1")
  assert.equal(router.canonicalUrl("/mcps/41", "", ""), "/plugins?tab=mcps&details=41")
  assert.equal(router.canonicalUrl("/plugins", "?tab=plugins&details=github", ""), null)
  assert.equal(router.canonicalUrl("/explore", "", ""), "/plugins")
  assert.equal(router.canonicalUrl("/explore", "?tab=plugins&details=github", "#tools"), "/plugins?tab=plugins&details=github#tools")
  assert.equal(router.canonicalUrl("/customize", "", ""), "/plugins")
  assert.equal(router.canonicalUrl("/customize", "?tab=plugins&details=github", "#tools"), "/plugins?tab=plugins&details=github#tools")
  assert.equal(router.canonicalUrl("/api/integrations/github", "", ""), null)
})

test("Plugins paths round-trip routes and normalize listed URLs", () => {
  assert.equal(router.pathOf("skills/acme/notes"), "/plugins?tab=skills&details=acme/notes")
  assert.equal(router.pathOf("people"), "/members")
  for (const route of ["integrations", "integrations/github", "mcps/41", "skills/new", "skills/acme/notes/edit", "skills/acme/a space/雪"]) {
    const url = new URL(router.urlOf(route), "http://example.test")
    assert.equal(router.routeOf(url.pathname, url.hash, url.search), route)
  }
  assert.equal(
    router.normalizedRouteUrl("/plugins?tab=skills&details=acme/notes&owner=zoe&view=others"),
    router.normalizedRouteUrl("/plugins?view=others&owner=zoe&tab=skills&details=acme%2Fnotes"),
  )
  assert.equal(
    router.normalizedRouteUrl("/explore?tab=skills&details=acme/notes&owner=zoe&view=others"),
    router.normalizedRouteUrl("/plugins?view=others&owner=zoe&tab=skills&details=acme%2Fnotes"),
  )
  assert.equal(
    router.normalizedRouteUrl("/customize?tab=skills&details=acme/notes&owner=zoe&view=others"),
    router.normalizedRouteUrl("/plugins?view=others&owner=zoe&tab=skills&details=acme%2Fnotes"),
  )
})

test("core paths are left to the browser", () => {
  for (const p of ["/api/me", "/auth/sso/google/start", "/webhook/wa", "/static/app.js", "/docs", "/openapi.json", "/healthz", "/readyz", "/version", "/mcps/oauth/callback", "/mcps/41/authorize", "/live/manifest.webmanifest"]) {
    assert.ok(router.isCorePath(p), p)
  }
  for (const p of ["/", "/people", "/mcps", "/mcps/41", "/live", "/apis", "/authors", "/login", "/account", "/usage"]) {
    assert.ok(!router.isCorePath(p), p)
  }
})

test("Members lives at /members; core's /people links rewrite to it", () => {
  assert.equal(router.routeOf("/members"), "people")
  assert.equal(router.pathOf("people"), "/members")
  assert.equal(router.urlOf("people", "?role=admin"), "/members?role=admin")
  assert.equal(router.canonicalUrl("/people", "", ""), "/members")
  assert.equal(router.canonicalUrl("/people", "?role=admin", "#members"), "/members?role=admin#members")
  assert.equal(router.canonicalUrl("/", "", "#people"), "/members")
  assert.equal(router.canonicalUrl("/members", "?role=admin", ""), null)
  assert.equal(router.canonicalUrl("/api/people", "", ""), null)
})

test("old filter names rewrite to the page's own words", () => {
  assert.equal(router.canonicalUrl("/plugins", "?tab=plugins&view=discover", ""), "/plugins?tab=plugins&view=available")
  assert.equal(router.canonicalUrl("/explore", "?tab=plugins&view=discover", ""), "/plugins?tab=plugins&view=available")
  assert.equal(router.canonicalUrl("/customize", "?tab=plugins&view=discover", ""), "/plugins?tab=plugins&view=available")
  assert.equal(router.canonicalUrl("/plugins", "?view=discover&q=crm", ""), "/plugins?view=available&q=crm")
  assert.equal(router.canonicalUrl("/automations", "?view=yours&page=2", "#top"), "/automations?page=2#top")
  assert.equal(router.canonicalUrl("/automations", "?view=yours", ""), "/automations")
  assert.equal(router.canonicalUrl("/people", "?acct=account&role=admin", ""), "/members?role=admin&account=yes")
  assert.equal(router.canonicalUrl("/members", "?acct=roster", ""), "/members?account=no")
  assert.equal(router.canonicalUrl("/members", "?account=no", ""), null)
  assert.equal(router.canonicalUrl("/plugins", "?tab=skills&view=others&owner=zoe", ""), null)
  assert.equal(router.canonicalUrl("/permissions", "?view=custom", ""), null)
})
