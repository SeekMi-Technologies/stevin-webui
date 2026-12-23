import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import test from "node:test"
import ts from "typescript"

async function load(name) {
  const source = await readFile(new URL(`../src/lib/${name}.ts`, import.meta.url), "utf8")
  const { outputText } = ts.transpileModule(source
    .replace('import { tr } from "@/i18n"', "const tr = (s, args = []) => s.replace(/\\{(\\d+)\\}/g, (match, i) => args[i] ?? match)")
    .replace('import { AuthApiError, restoreSession } from "@/lib/auth-api"', ""), {
    compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext },
  })
  return import("data:text/javascript;base64," + Buffer.from(outputText).toString("base64"))
}
const { canManageConnection, connectRedirect, installedAppLabel, usesAppInstall } = await load("integrations")
const { managedMcpPlugin, managedMcpUrlConflict, mcpConfirmationMode, normalizeMcpName, VALID_MCP_NAME } = await load("mcps")
const { api, errorText } = await load("api")

test("demo MCP permissions show fixture tools before connecting", async () => {
  const source = await readFile(new URL("../src/pages/mcps.tsx", import.meta.url), "utf8")
  assert.match(source, /const toolGroups = groups\.map\(/)
  assert.match(source, /tools: toolGroups\.flatMap\([^\n]+\), tool_groups: toolGroups/)
})

test("demo MCP confirmation and refresh settings belong to the installation", async () => {
  const source = await readFile(new URL("../src/pages/mcps.tsx", import.meta.url), "utf8")
  assert.match(source, /onUpdateSettings=\{\(settings\) => setInstalled\(/)
  assert.match(source, /item\.id === sub \? \{ \.\.\.item, \.\.\.settings \} : item/)
  assert.match(source, /confirmation_mode: mcpConfirmationMode\(m\.confirmationMode\)[^\n]+refreshed_at: m\.refreshedAt/)
  assert.match(source, /onUpdateSettings\(\{ refreshedAt: new Date\(\)\.toISOString\(\) \}\)/)
  assert.match(source, /onUpdateSettings\(\{ confirmationMode: confirmation_mode \}\)/)
})

test("MCP confirmation defaults to deletes but honors explicit settings", () => {
  assert.equal(mcpConfirmationMode(undefined), "deletes")
  for (const mode of ["always", "writes", "deletes"]) assert.equal(mcpConfirmationMode(mode), mode)
  assert.equal(mcpConfirmationMode("invalid"), "always")
  assert.equal(mcpConfirmationMode(null), "always")
})

test("demo MCP changes persist to the installation list loaded after section navigation", async () => {
  const source = await readFile(new URL("../src/pages/mcps.tsx", import.meta.url), "utf8")
  assert.match(source, /useState<DemoInstallation\[\]>\(\(\) => \[\.\.\.mcpInstalled\]\)/)
  assert.match(source, /const setInstalled = [\s\S]*?const next = update\(mcpInstalled\)\s+mcpInstalled\.splice\(0, mcpInstalled\.length, \.\.\.next\)\s+setInstalledSnapshot\(next\)/)
  assert.match(source, /setInstalled\(\(a\) => a\.filter\(\(x\) => x\.id !== removing!\.id\)\)/)
})

test("app installation is a card capability, not a change to legacy or channel connections", () => {
  const install = { private_connect: true, kind: "toolkit", link_mode: "click" }
  assert.equal(usesAppInstall(install), true)
  assert.equal(usesAppInstall({ ...install, private_connect: undefined }), false)
  assert.equal(usesAppInstall({ ...install, kind: "channel" }), false)
  assert.equal(usesAppInstall({ ...install, form: ["app_id"] }), false)
  assert.equal(usesAppInstall({ ...install, link_mode: "copy" }), false)
})

test("installed app summary uses the installation target and optional repository count", () => {
  assert.equal(installedAppLabel({ account: "acme", repo_count: 3 }), "已连接：acme · 已授权 3 个仓库")
  assert.equal(installedAppLabel({ account: "acme", repo_count: 0 }), "已连接：acme · 已授权 0 个仓库")
  assert.equal(installedAppLabel({ account: "acme" }), "已连接：acme")
  assert.equal(installedAppLabel({}), "已连接")
})

test("managed MCPs link to their owning plugin, not another MCP connection flow", () => {
  assert.deepEqual(managedMcpPlugin("github"), { route: "integrations/github", label: "前往 GitHub 插件管理" })
  assert.deepEqual(managedMcpPlugin("example"), { route: "integrations/example", label: "前往插件管理" })
  assert.equal(managedMcpPlugin(null), null)
})

test("duplicate managed MCP endpoints point to the plugin from the 409 detail", () => {
  const message = "This MCP endpoint is managed by the Reports plugin."
  const detail = { code: "managed_mcp_url", message, managed_by: "reports" }
  assert.deepEqual(managedMcpUrlConflict(409, detail), { message, route: "integrations/reports" })
  assert.equal(managedMcpUrlConflict(409, "different address"), null)
  assert.equal(managedMcpUrlConflict(400, detail), null)
  assert.equal(managedMcpUrlConflict(409, { ...detail, managed_by: ".." }), null)
})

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
