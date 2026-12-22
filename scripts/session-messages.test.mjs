import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import test from "node:test"
import ts from "typescript"

const source = await readFile(new URL("../src/lib/sessions.ts", import.meta.url), "utf8")
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2023 } })
const api = "data:text/javascript," + encodeURIComponent("export const api = async (path) => path")
const i18n = "data:text/javascript," + encodeURIComponent("export const lang = () => 'zh'; export const tr = (s) => s")
const query = "data:text/javascript," + encodeURIComponent("export const useQuery = () => ({})")
const { demoSessionMessages, demoListSessions, fetchSessionMessages } = await import(
  "data:text/javascript;base64," + Buffer.from(outputText.replace("@/lib/api", api).replace("@/i18n", i18n).replace("@tanstack/react-query", query)).toString("base64"))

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
