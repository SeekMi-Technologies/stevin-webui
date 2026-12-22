import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import test from "node:test"
import ts from "typescript"

const source = await readFile(new URL("../src/lib/auth-api.ts", import.meta.url), "utf8")
async function load(mode) {
  const { outputText } = ts.transpileModule(source.replace("import.meta.env.VITE_AUTH_MODE", JSON.stringify(mode)), {
    compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext },
  })
  return import("data:text/javascript;base64," + Buffer.from(outputText).toString("base64"))
}
const demo = await load("demo")
const live = await load("live")

test("safe next defaults, encoding, normalization, and redirect rejection", () => {
  const original = globalThis.window
  globalThis.window = { location: { origin: "https://console.example" } }
  try {
    for (const value of [null, "", "https://evil.example", "//evil.example", "/\\evil.example", "/%2fevil.example", "/login", "/auth/me", "/%61uth/me", "/x/../login", "/x/..//evil.example", "/x%0d%0a", "/bad%"]) {
      assert.equal(live.sanitizeNext(value), "/", String(value))
    }
    for (const path of ["/people?sort=name#members", "/tasks?q=100%25", "/tasks?q=hello%20world"]) {
      assert.equal(live.sanitizeNext(path), path)
      assert.equal(live.sanitizeNext(live.sanitizeNext(path)), path)
      assert.equal(live.ssoStartUrl("feishu", path), "/auth/sso/feishu/start?next=" + encodeURIComponent(path))
    }
    assert.equal(live.ssoStartUrl("slack", "//evil.example"), "/auth/sso/slack/start?next=%2F")
  } finally {
    globalThis.window = original
  }
})

test("live helpers send exact endpoint, verb, credentials and JSON contracts", async () => {
  const original = globalThis.fetch
  const calls = []
  globalThis.fetch = async (path, options) => {
    calls.push({ path, ...options })
    return new Response(JSON.stringify({ ok: true }), { status: 200 })
  }
  try {
    await live.passwordLogin({ email: "member@example.test", password: "hunter2" })
    await live.sendEmailCode({ email: "member@example.test" })
    await live.verifyEmailCode({ email: "member@example.test", code: "123456" })
    await live.getSession()
    await live.refreshSession()
    await live.refreshSession({ refresh_token: "test-refresh" })
    await live.logout()
    assert.deepEqual(calls.map(({ path, method, body }) => ({ path, method, body: body === undefined ? undefined : JSON.parse(body) })), [
      { path: "/auth/login", method: "POST", body: { email: "member@example.test", password: "hunter2" } },
      { path: "/auth/email/start", method: "POST", body: { email: "member@example.test" } },
      { path: "/auth/email/verify", method: "POST", body: { email: "member@example.test", code: "123456" } },
      { path: "/auth/me", method: "GET", body: undefined },
      { path: "/auth/refresh", method: "POST", body: {} },
      { path: "/auth/refresh", method: "POST", body: { refresh_token: "test-refresh" } },
      { path: "/auth/logout", method: "POST", body: undefined },
    ])
    for (const call of calls) {
      assert.equal(call.credentials, "include")
      assert.equal(call.cache, "no-store")
      assert.equal(call.headers["Content-Type"], "application/json")
    }
  } finally {
    globalThis.fetch = original
  }
})

test("live failures preserve status/detail and reject malformed or unavailable responses", async () => {
  const original = globalThis.fetch
  try {
    globalThis.fetch = async () => new Response(JSON.stringify({ detail: "invalid or expired code" }), { status: 401 })
    await assert.rejects(live.verifyEmailCode({ email: "", code: "" }), (error) => error instanceof live.AuthApiError && error.status === 401 && error.message === "invalid or expired code")
    globalThis.fetch = async () => new Response(JSON.stringify({ detail: "invalid email or password" }), { status: 401 })
    await assert.rejects(live.passwordLogin({ email: "", password: "" }), (error) => error instanceof live.AuthApiError && error.status === 401 && error.message === "invalid email or password")
    globalThis.fetch = async () => new Response(JSON.stringify({ detail: "too many attempts" }), { status: 429 })
    await assert.rejects(live.passwordLogin({ email: "", password: "x" }), (error) => error instanceof live.AuthApiError && error.status === 429)
    globalThis.fetch = async () => new Response("unavailable", { status: 503 })
    await assert.rejects(live.getSession(), SyntaxError)
    globalThis.fetch = async () => { throw new TypeError("Network error") }
    await assert.rejects(live.sendEmailCode({ email: "" }), TypeError)
  } finally {
    globalThis.fetch = original
  }
})

test("demo password and email code reject bad credentials and make no requests", async () => {
  const original = globalThis.fetch
  globalThis.fetch = () => { throw new Error("Demo must not fetch") }
  try {
    assert.equal(demo.AUTH_ENDPOINTS.login, "/auth/login")
    for (const password of ["", "wrong"]) {
      await assert.rejects(demo.passwordLogin({ email: "member@example.test", password }), { message: "invalid email or password" })
    }
    assert.equal((await demo.passwordLogin({ email: "member@example.test", password: "hunter2" })).user.email, "member@example.test")
    assert.equal((await demo.sendEmailCode({ email: "unknown@example.test" })).status, "If the account can sign in, a code has been sent.")
    for (const code of ["000000", "", "12345", "abcdef"]) {
      await assert.rejects(demo.verifyEmailCode({ email: "member@example.test", code }), { message: "invalid or expired code" })
    }
    assert.equal((await demo.verifyEmailCode({ email: "member@example.test", code: "012345" })).token_type, "bearer")
    assert.equal((await demo.getSession()).id, "demo")
    assert.equal((await demo.refreshSession()).token_type, "bearer")
    assert.equal((await demo.logout()).status, "logged out")
  } finally {
    globalThis.fetch = original
  }
})

test("completion goes home in demo, or to the sanitized live next and forced-password redirect", () => {
  const original = globalThis.window
  const destinations = []
  globalThis.window = { location: { origin: "https://console.example", assign: (path) => destinations.push(path), hash: "" } }
  const response = { user: { must_change_password: false } }
  try {
    demo.completeSignIn(response, "/people")
    live.completeSignIn(response, "/people")
    live.completeSignIn(response, "//evil.example")
    live.completeSignIn({ user: { must_change_password: true } }, "/people")
    assert.deepEqual(destinations, ["/", "/people", "/", "/account"])
  } finally {
    globalThis.window = original
  }
})

let fresh = 0
async function freshLive() {
  const { outputText } = ts.transpileModule(source.replace("import.meta.env.VITE_AUTH_MODE", JSON.stringify("live")) + `\n// ${++fresh}`, {
    compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext },
  })
  return import("data:text/javascript;base64," + Buffer.from(outputText).toString("base64"))
}

async function withBrowser({ locks = true, routes }, run) {
  const saved = { fetch: globalThis.fetch, navigator: Object.getOwnPropertyDescriptor(globalThis, "navigator"), localStorage: Object.getOwnPropertyDescriptor(globalThis, "localStorage") }
  const calls = []
  const store = new Map()
  let held = Promise.resolve()
  const lockManager = { request: (name, options, work) => { const run = held.then(() => work()); held = run.catch(() => {}); return run } }
  Object.defineProperty(globalThis, "navigator", { value: locks ? { locks: lockManager } : {}, configurable: true })
  Object.defineProperty(globalThis, "localStorage", { value: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }, configurable: true })
  globalThis.fetch = async (path, options) => {
    calls.push(`${options.method} ${path}`)
    return new Response(JSON.stringify({}), { status: routes[path] ?? 500 })
  }
  try {
    await run(calls, store)
  } finally {
    globalThis.fetch = saved.fetch
    for (const key of ["navigator", "localStorage"]) {
      if (saved[key]) Object.defineProperty(globalThis, key, saved[key])
      else delete globalThis[key]
    }
  }
}

test("restoreSession rotates once for concurrent 401s, under the shared lock", async () => {
  const auth = await freshLive()
  await withBrowser({ routes: { "/auth/me": 401, "/auth/refresh": 200 } }, async (calls) => {
    assert.deepEqual(await Promise.all([auth.restoreSession(), auth.restoreSession()]), [true, true])
    assert.deepEqual(calls, ["GET /auth/me", "POST /auth/refresh"])
  })
})

test("restoreSession skips rotation when another tab already did, and reports a lapsed session", async () => {
  const auth = await freshLive()
  await withBrowser({ routes: { "/auth/me": 200 } }, async (calls) => {
    assert.equal(await auth.restoreSession(), true)
    assert.deepEqual(calls, ["GET /auth/me"])
  })
  await withBrowser({ routes: { "/auth/me": 401, "/auth/refresh": 401 } }, async () => {
    assert.equal(await auth.restoreSession(), false)
  })
  await withBrowser({ routes: { "/auth/me": 503 } }, async () => {
    await assert.rejects(auth.restoreSession(), (error) => error instanceof auth.AuthApiError && error.status === 503)
  })
})

test("restoreSession never rotates without Web Locks, after logout, or in demo", async () => {
  const auth = await freshLive()
  await withBrowser({ locks: false, routes: {} }, async (calls) => {
    assert.equal(await auth.restoreSession(), false)
    assert.deepEqual(calls, [])
  })
  await withBrowser({ routes: { "/auth/logout": 200, "/auth/me": 401, "/auth/refresh": 200 } }, async (calls, store) => {
    await auth.logout()
    assert.equal(await auth.restoreSession(), false)
    assert.deepEqual(calls, ["POST /auth/logout"])
    assert.ok(store.get("hl-logout-generation"))
  })
  assert.equal(await demo.restoreSession(), false)
})

test("only a failed logout asks for the session to be read again", async () => {
  const auth = await freshLive()
  const seen = []
  const stop = auth.onLogoutFailed(() => seen.push(auth.isSigningOut()))
  await withBrowser({ routes: { "/auth/logout": 503 } }, () => assert.rejects(auth.logout()))
  assert.deepEqual(seen, [false])
  await withBrowser({ routes: { "/auth/logout": 200 } }, () => auth.logout())
  assert.deepEqual(seen, [false])
  stop()
})

test("a failed logout is not treated as done: it rejects and rotation works again", async () => {
  const auth = await freshLive()
  await withBrowser({ routes: { "/auth/logout": 503, "/auth/me": 401, "/auth/refresh": 200 } }, async (calls) => {
    await assert.rejects(auth.logout(), (error) => error instanceof auth.AuthApiError && error.status === 503)
    assert.equal(await auth.restoreSession(), true)
    assert.deepEqual(calls, ["POST /auth/logout", "GET /auth/me", "POST /auth/refresh"])
  })
})
