import assert from "node:assert/strict"
import test from "node:test"

import { addTranscript } from "../src/lib/live-lines.ts"

// Each event: [kind, id, text, continues], in the order core sends them.
const lines = (events) => events.reduce((all, [kind, id, text, continues], i) =>
  addTranscript(all, kind, id, text, continues, 1000 + i * 100), [])
const play = (events) => lines(events).toSorted((a, b) => a.at - b.at).map((l) => [l.who, l.text])

const question = [
  ["caller_partial", "heard-1", "请问,加拿大的"],
  ["caller_partial", "heard-1", "首都是"],
]
const answered = [["you", "请问,加拿大的首都是哪里?"], ["stevin", "加拿大的首都是渥太华。"]]

test("last words said during the reply stay with their question, under its id or one continuing it", () => {
  for (const id of ["heard-1", "heard-2"]) {
    const events = [...question,
      ...(id === "heard-2" ? [["caller", "heard-1", "请问,加拿大的首都是"]] : []),
      ["assistant", "say-2", "加拿大的首都是"],
      ["caller_partial", id, "哪里", "heard-1"],
      ["assistant", "say-2", "渥太华。"],
      ["caller_partial", id, "?", "heard-1"]]
    assert.deepEqual(play(events), answered)
    assert.deepEqual(play([...events, ["caller", id, id === "heard-1" ? "请问,加拿大的首都是哪里?" : "哪里?"]]), answered)
  }
})

test("words under a new id that continues nothing are their own line, however soon", () => {
  assert.deepEqual(play([
    ["caller_partial", "heard-1", "你好"], ["assistant", "say-1", "你好。"],
    ["caller", "heard-1", "你好"],
    ["caller_partial", "heard-2", "二加三"], ["caller_partial", "heard-2", "等于几?"],
    ["assistant", "say-2", "五。"], ["caller", "heard-2", "二加三等于几?"],
  ]), [["you", "你好"], ["stevin", "你好。"], ["you", "二加三等于几?"], ["stevin", "五。"]])
})

test("several ids can continue one question", () => {
  assert.deepEqual(play([
    ["caller_partial", "heard-4", "最大的行星是"], ["assistant", "say-9", "是木星。"],
    ["caller_partial", "heard-5", "哪", "heard-4"], ["caller", "heard-5", "哪"],
    ["assistant", "say-10", "对,"], ["caller_partial", "heard-6", "颗?", "heard-4"],
  ]), [["you", "最大的行星是哪颗?"], ["stevin", "是木星。"], ["stevin", "对,"]])
})

test("the final wording replaces only what was said under its own id", () => {
  assert.deepEqual(play([
    ["caller_partial", "heard-1", "find invoices form"], ["caller", "heard-1", "Find invoices from"],
    ["assistant", "say-1", "Sure."], ["caller_partial", "heard-2", " last november", "heard-1"],
    ["caller", "heard-2", " last November"],
  ]), [["you", "Find invoices from last November"], ["stevin", "Sure."]])
})

test("dropping a turn removes its words and nothing else", () => {
  const events = [...question, ["assistant", "say-2", "渥太华。"]]
  assert.deepEqual(play([...events, ["caller_partial", "heard-2", "嗯", "heard-1"], ["caller_drop", "heard-2", ""]]),
    [["you", "请问,加拿大的首都是"], ["stevin", "渥太华。"]])
  assert.deepEqual(play([...events, ["caller_drop", "heard-1", ""]]), [["stevin", "渥太华。"]])
  // ... and what is being said now is the reply again, not the question it answered.
  const all = lines([...events, ["caller_partial", "heard-2", "嗯", "heard-1"], ["caller_drop", "heard-2", ""]])
  assert.equal(all.toSorted((a, b) => b.seen - a.seen)[0].who, "stevin")
})

test("the line being said now is the one that changed last", () => {
  const all = lines([...question, ["assistant", "say-2", "渥太华。"], ["caller_partial", "heard-1", "哪里?"]])
  assert.equal(all.toSorted((a, b) => b.seen - a.seen)[0].who, "you")
})
