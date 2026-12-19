import assert from "node:assert/strict"
import test from "node:test"

import {
  applyCallMute,
  attachCallTrack,
  releaseCallAll,
  releaseCallMedia,
  shouldHandleMuteKey,
} from "../src/lib/live-call-media.ts"

function fakeTrack() {
  return {
    enabled: true,
    stopped: false,
    stop() { this.stopped = true },
  }
}

test("mute intent before track creation is applied before pc.addTrack and stays in sync across toggles", () => {
  const call = { muted: false }
  const addedStates = []
  const pc = {
    closed: false,
    close() { this.closed = true },
    addTrack(track) { addedStates.push(track.enabled) },
  }
  const track = fakeTrack()
  const stream = { getTracks: () => [track] }

  // Toggle twice before track exists: mute -> unmute -> mute.
  applyCallMute(call, true)
  applyCallMute(call, false)
  applyCallMute(call, true)
  assert.equal(call.muted, true)

  // Track created and attached while muted: must already be disabled before addTrack.
  attachCallTrack(call, pc, track, stream)
  assert.deepEqual(addedStates, [false])
  assert.equal(track.enabled, false)

  // Toggle twice after track exists: unmute -> mute.
  applyCallMute(call, false)
  assert.equal(track.enabled, true)
  applyCallMute(call, true)
  assert.equal(track.enabled, false)
})

test("releaseCallMedia stops mic, out, audio, context and RTC immediately even before WebSocket closes", () => {
  const micTrack = fakeTrack()
  const outTrack = fakeTrack()
  let pcClosed = false
  let audioPaused = false
  let ctxClosed = false
  let wsClosed = false

  const call = {
    pc: { close() { pcClosed = true }, addTrack() {} },
    mic: { getTracks: () => [micTrack] },
    out: { getTracks: () => [outTrack] },
    track: outTrack,
    audio: { pause() { audioPaused = true }, srcObject: {} },
    ctx: { close: async () => { ctxClosed = true } },
    ws: {
      readyState: 1,
      onopen: () => {},
      onmessage: () => {},
      onerror: () => {},
      onclose: () => {},
      send() {},
      close() { wsClosed = true },
    },
    ending: true,
  }

  releaseCallMedia(call)
  assert.equal(pcClosed, true)
  assert.equal(micTrack.stopped, true)
  assert.equal(outTrack.stopped, true)
  assert.equal(audioPaused, true)
  assert.equal(ctxClosed, true)
  // Control socket is still untouched so signaling close can complete independently.
  assert.equal(wsClosed, false)
  assert.ok(call.ws)

  // Subsequent full release closes socket and safely no-ops on already-released media.
  releaseCallAll(call)
  assert.equal(wsClosed, true)
  assert.equal(call.ws, undefined)
})

test("shouldHandleMuteKey ignores held-down repeat events and modified shortcuts", () => {
  assert.equal(shouldHandleMuteKey({ key: "m", repeat: false }), true)
  assert.equal(shouldHandleMuteKey({ key: "M", repeat: false }), true)
  assert.equal(shouldHandleMuteKey({ key: "m", repeat: true }), false)
  assert.equal(shouldHandleMuteKey({ key: "m", metaKey: true }), false)
  assert.equal(shouldHandleMuteKey({ key: "m", ctrlKey: true }), false)
  assert.equal(shouldHandleMuteKey({ key: "k", repeat: false }), false)
})
