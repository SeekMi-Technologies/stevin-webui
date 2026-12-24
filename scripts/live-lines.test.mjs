import assert from "node:assert/strict"
import test from "node:test"

import { addTranscript, readLines } from "../src/lib/live-lines.ts"

// Each event: [arrival ms, kind, id, text, at, end], positions in 24 kHz samples as core sends them.
const play = (events) => readLines(events.reduce((all, [now, kind, id, text, at, end]) =>
  addTranscript(all, kind, id, text, { at, end }, now), []))
  .toSorted((a, b) => a.at - b.at).map((l) => [l.who, l.text])

const question = [
  [13732, "caller_partial", "heard-1", "请问", 192000, 196800],
  [14377, "caller_partial", "heard-1", ",法国的首都是", 206400, 225600],
]
const reply = [
  [15100, "assistant", "say-2", " 法国的首都是", 235200],
  [16856, "assistant", "say-2", "巴黎。", 264000],
]
const answered = [["you", "请问,法国的首都是哪里?"], ["stevin", " 法国的首都是巴黎。"]]

test("last words that arrive under a new id during the reply stay with their question", () => {
  assert.deepEqual(play([...question,
    [15090, "caller", "heard-1", "请问,法国的首都是"], ...reply,
    [16900, "caller_partial", "heard-2", "哪里?", 240000, 244800],
    [18900, "caller", "heard-2", "哪里?"]]), answered)
})

test("last words that arrive late under the same id stay with their question", () => {
  for (const at of [230400, 262000]) {
    assert.deepEqual(play([...question, ...reply,
      [16900, "caller_partial", "heard-1", "哪里?", at, at + 4800],
      [18900, "caller", "heard-1", "请问,法国的首都是哪里?"]]), at === 230400 ? answered
      : [["you", "请问,法国的首都是"], ["stevin", " 法国的首都是巴黎。"], ["you", "哪里?"]])
  }
})

test("last words said over the end of a short reply stay with their question", () => {
  // As recorded on a call: the live view must be right before the final text arrives.
  assert.deepEqual(play([
    [10441340, "caller_partial", "heard-8", "请问,地球最大的海洋", 3254400, 3297600],
    [10441515, "caller_partial", "heard-8", "是", 3297600, 3302400],
    [10442033, "assistant", "say-9", " 太平", 3307200],
    [10442256, "assistant", "say-9", "洋", 3312000],
    [10442414, "assistant", "say-9", "。", 3316800],
    [10443011, "caller_partial", "heard-8", " 哪个", 3331200, 3336000],
    [10443160, "caller_partial", "heard-8", "?", 3336000, 3340800],
  ]), [["you", "请问,地球最大的海洋是 哪个?"], ["stevin", " 太平洋。"]])
})

test("a new request after the reply is its own line, under the same id or a new one", () => {
  const next = ["you", "有哪座著名的铁塔?"]
  assert.deepEqual(play([...question, ...reply,
    [16900, "caller_partial", "heard-1", "哪里?", 230400, 235200],
    [23776, "caller_partial", "heard-1", "有哪座著名的铁塔?", 432000, 513600],
    [26000, "caller", "heard-1", "请问,法国的首都是哪里?有哪座著名的铁塔?"]]), [...answered, next])
  assert.deepEqual(play([...question,
    [15090, "caller", "heard-1", "请问,法国的首都是"], ...reply,
    [16900, "caller_partial", "heard-2", "哪里?", 240000, 244800],
    [18900, "caller", "heard-2", "哪里?"],
    [23776, "caller_partial", "heard-3", "有哪座著名的铁塔?", 432000, 513600],
    [26000, "caller", "heard-3", "有哪座著名的铁塔?"]]), [...answered, next])
})

test("words spoken after a short reply are not pulled back in front of it", () => {
  assert.deepEqual(play([
    [1000, "caller_partial", "heard-1", "你好", 24000, 30000],
    [1500, "caller", "heard-1", "你好"],
    [1600, "assistant", "say-1", " 你好。", 36000],
    [3000, "caller_partial", "heard-2", "查一下任务", 54000, 80000],
  ]), [["you", "你好"], ["stevin", " 你好。"], ["you", "查一下任务"]])
})

test("a quick request after a short reply is its own line under the same id", () => {
  const events = [
    [1000, "caller_partial", "heard-1", "你好", 24000, 30000],
    [1600, "assistant", "say-1", " 你好。", 36000],
    [3000, "caller_partial", "heard-1", "查一下", 54000, 66000],
    [3300, "caller_partial", "heard-1", "任务", 66000, 80000],
  ]
  const expected = [["you", "你好"], ["stevin", " 你好。"], ["you", "查一下任务"]]
  assert.deepEqual(play(events), expected)
  assert.deepEqual(play([...events, [4500, "caller", "heard-1", "你好查一下任务"]]), expected)
})

test("words without a position fall back to when they arrived", () => {
  assert.deepEqual(play([
    [1000, "caller_partial", "heard-1", "one"], [1500, "caller_partial", "heard-1", " two"],
    [2000, "assistant", "say-1", "ok"], [4000, "caller_partial", "heard-1", " three"],
    [4500, "caller", "heard-1", "one two three"],
  ]), [["you", "one two"], ["stevin", "ok"], ["you", " three"]])
})

test("a positioned request after a reply does not join a line without a position", () => {
  assert.deepEqual(play([
    [1000, "caller_partial", "heard-1", "你好"],
    [1600, "assistant", "say-1", " 你好。", 36000],
    [2100, "caller_partial", "heard-1", "查一下任务", 60000, 80000],
  ]), [["you", "你好"], ["stevin", " 你好。"], ["you", "查一下任务"]])
})

test("dropping a turn removes its late last words and nothing else", () => {
  assert.deepEqual(play([...question, [15090, "caller", "heard-1", "请问,法国的首都是"], ...reply,
    [16900, "caller_partial", "heard-2", "嗯", 240000, 244800], [17000, "caller_drop", "heard-2", ""]]),
  [["you", "请问,法国的首都是"], ["stevin", " 法国的首都是巴黎。"]])
})
