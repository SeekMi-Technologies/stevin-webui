import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import test from "node:test"
import ts from "typescript"

const module = (code) => "data:text/javascript;base64," + Buffer.from(code).toString("base64")
const compile = async (file) => ts.transpileModule(await readFile(new URL(file, import.meta.url), "utf8"),
  { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2023 } }).outputText
const api = module("export const api = async (path) => path")
const i18n = module("export const lang = () => 'zh'; export const tr = (s) => s")
const query = module("export const useQuery = () => ({})")
const demo = module((await compile("../src/demo/sessions.ts")).replace("@/i18n", i18n))
const { demoSessionMessages, demoListSessions, fetchSessionMessages, isVoiceChannel, parseSessionChannel } = await import(module(
  (await compile("../src/lib/sessions.ts")).replace("@/lib/api", api).replace("@/i18n", i18n).replace("@/demo", demo).replace("@tanstack/react-query", query)))

test("a plain open asks for the newest page and nothing else", async () => {
  assert.equal(await fetchSessionMessages("dm:a b", null, 50), "/api/sessions/dm%3Aa%20b/messages?limit=50")
  assert.equal(await fetchSessionMessages("s"), "/api/sessions/s/messages?limit=50")
})

test("each cursor maps to its own query parameter", async () => {
  assert.equal(await fetchSessionMessages("s", 7, 50), "/api/sessions/s/messages?limit=50&before_id=7")
  assert.equal(await fetchSessionMessages("s", { beforeId: 7 }, 50), "/api/sessions/s/messages?limit=50&before_id=7")
  assert.equal(await fetchSessionMessages("s", { afterId: 7 }, 50), "/api/sessions/s/messages?limit=50&after_id=7")
  assert.equal(await fetchSessionMessages("s", { aroundId: 7 }, 50), "/api/sessions/s/messages?limit=50&around_id=7")
})

test("a demo session opened on its oldest message holds that message", () => {
  const session = demoListSessions(null, 50).sessions.find((s) => s.message_count > 4)
  const newest = demoSessionMessages(session.session_id, null, 4)
  let first = newest
  while (first.earlier_before_id != null) first = demoSessionMessages(session.session_id, first.earlier_before_id, 4)
  const oldest = first.messages[0].id
  assert.ok(!newest.messages.some((m) => m.id === oldest))
  const around = demoSessionMessages(session.session_id, null, 4, oldest)
  assert.equal(around.around_found, true)
  assert.equal(around.messages[0].id, oldest)
  assert.equal(around.earlier_before_id, null)
  assert.equal(around.messages.at(-1).id, newest.messages.at(-1).id)
})

test("a demo target that is not in the session falls back to the newest page", () => {
  const session = demoListSessions(null, 50).sessions[0]
  const page = demoSessionMessages(session.session_id, null, 4, 999_999_999)
  assert.equal(page.around_found, false)
  assert.deepEqual(page.messages, demoSessionMessages(session.session_id, null, 4).messages)
})

test("a browser Live call session is a voice session", () => {
  const id = "dm:acme:web:person-1:WEB0123456789abcdef0123456789abcdef"
  assert.equal(parseSessionChannel(id), "voice")
  assert.equal(isVoiceChannel(parseSessionChannel(id)), true)
})

test("a phone call session is spoken too", () => {
  assert.equal(parseSessionChannel("dm:acme:phone:person-1:CA123"), "phone")
  assert.equal(isVoiceChannel("phone"), true)
})

test("typed sessions keep their channel", () => {
  assert.equal(parseSessionChannel("dm:acme:web:person-1"), "web")
  assert.equal(parseSessionChannel("dm:acme:web:person-1:webinar"), "web")
  assert.equal(parseSessionChannel("dm:acme:slack:U1"), "slack")
  assert.equal(isVoiceChannel("web"), false)
})
