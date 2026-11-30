import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import test from "node:test"
import ts from "typescript"

async function load(name) {
  const source = await readFile(new URL(`../src/lib/${name}.ts`, import.meta.url), "utf8")
  const { outputText } = ts.transpileModule(source
    .replace('import { tr } from "@/i18n"', "const tr = (s) => s")
    .replace('import { AuthApiError, restoreSession } from "@/lib/auth-api"', ""), {
    compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext },
  })
  return import("data:text/javascript;base64," + Buffer.from(outputText).toString("base64"))
}
const { canManageConnection, connectRedirect } = await load("integrations")
const { managedToolSelection, normalizeMcpName, VALID_MCP_NAME } = await load("mcps")
const { api, errorText } = await load("api")

test("private connect uses the pending POST URL, without affecting old GitHub and Slack", () => {
  const url = "https://github.com/apps/demo/installations/new?state=synthetic"
  const pending = { state: "pending", url }
  assert.equal(connectRedirect({ id: "another-provider", private_connect: true }, pending), url)
  assert.equal(connectRedirect({ id: "github", private_connect: true }, { ...pending, url: null }), null)
  assert.equal(connectRedirect({ id: "github", private_connect: true }, { ...pending, state: "error" }), null)
  assert.equal(connectRedirect({ id: "github" }, pending), null)
  const slack = "https://slack.com/oauth/v2/authorize"
  assert.equal(connectRedirect({ id: "slack" }, { ...pending, url: slack }), slack)
  assert.equal(connectRedirect({ id: "slack", private_connect: true }, { ...pending, url: slack }), slack)
  assert.equal(connectRedirect({ id: "slack" }, pending), null)
  for (const url of ["javascript:alert(1)", "//github.com/apps/demo", "not a URL", "https://test@example.com/"]) {
    assert.equal(connectRedirect({ id: "github", private_connect: true }, { ...pending, url }), null)
  }
})

test("private installation requires both granted scopes, not an owner role", () => {
  const write = (permission) => permission === "integrations:write"
  const install = (permission) => permission === "integrations:install"
  const granted = (permission) => write(permission) || install(permission)
  const card = { id: "github", private_connect: true }
  assert.equal(canManageConnection(card, write, "admin"), false)
  assert.equal(canManageConnection(card, install, "admin"), false)
  assert.equal(canManageConnection(card, granted, "admin"), true)
  assert.equal(canManageConnection(card, write, "owner"), false)
  assert.equal(canManageConnection({ id: "slack", private_connect: true }, granted, "admin"), true)
  assert.equal(canManageConnection({ id: "github" }, write, "admin"), true)
  assert.equal(canManageConnection({ id: "slack" }, granted, "admin"), false)
  assert.equal(canManageConnection({ id: "slack" }, write, "owner"), true)
})

test("integration errors retain backend details without changing generic 403/404 handling", async (t) => {
  t.mock.method(globalThis, "fetch", async (path) => new Response(
    JSON.stringify(path === "/missing" ? { detail: "GitHub installation is unavailable" }
      : path === "/forbidden" ? { detail: "same-origin request required" }
        : path === "/conflict" ? { error: "use this org's host" } : { detail: "" }),
    { status: path === "/missing" ? 404 : path === "/conflict" ? 409 : 403 },
  ))
  for (const [path, detail] of [["/missing", "GitHub installation is unavailable"], ["/forbidden", "same-origin request required"], ["/conflict", "use this org's host"]]) {
    await assert.rejects(api(path), (error) => {
      assert.equal(errorText(error, { preferDetail: true }), detail)
      if (path !== "/conflict") assert.notEqual(errorText(error), detail)
      return true
    })
  }
  await assert.rejects(api("/empty"), (error) => errorText(error, { preferDetail: true }) === errorText(error))
})

test("custom MCP names normalize before matching the core identifier rule", () => {
  assert.equal(normalizeMcpName(" Foo-2 "), "foo-2")
  for (const value of [" Foo-2 ", "1", "a".repeat(24)]) assert.match(normalizeMcpName(value), VALID_MCP_NAME)
  for (const value of ["-foo", "a".repeat(25), "a_b", "a b", ""]) assert.doesNotMatch(normalizeMcpName(value), VALID_MCP_NAME)
})

test("managed tool edits preserve drifted pins unless explicitly removed", () => {
  const tools = [{ name: "drift", selected: true, changed: true }, { name: "not-selected", changed: true }]
  assert.deepEqual(managedToolSelection(tools, new Set(["read"])), ["read", "drift"])
  assert.deepEqual(managedToolSelection(tools, new Set(["read"]), ["drift"]), ["read"])
  assert.deepEqual(managedToolSelection(tools, new Set(["read", "drift"])), ["read", "drift"])
})
