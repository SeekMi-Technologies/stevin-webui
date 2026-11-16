import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import test from "node:test"
import ts from "typescript"

const source = await readFile(new URL("../src/lib/live-call.ts", import.meta.url), "utf8")
const { outputText } = ts.transpileModule(source.replace('import * as React from "react"', 'const React = globalThis.__liveReact'), {
  compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext },
})
let serial = 0
async function harness(t, { micDenied = false, status = 200, offline = false } = {}) {
  const slots = [], cleanups = [], events = [], tracks = [], restores = []
  let cursor = 0
  const mock = (key, value) => {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value })
    restores.push(() => { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key] })
  }
  const track = () => { const t = { enabled: true, stopped: false, stop() { this.stopped = true } }; tracks.push(t); return t }
  const stream = () => { const t = track(); return { getTracks: () => [t], getAudioTracks: () => [t] } }
  mock('__liveReact', {
    useState(initial) { const i = cursor++; if (!(i in slots)) slots[i] = initial; return [slots[i], value => { slots[i] = typeof value === 'function' ? value(slots[i]) : value }] },
    useRef(initial) { const i = cursor++; return slots[i] ??= { current: initial } },
    useCallback: fn => fn,
    useEffect(fn) { const i = cursor++; if (!(i in slots)) { slots[i] = true; cleanups.push(fn()) } },
  })
  mock('window', { location: { href: 'https://console.example/live', assign() {} }, addEventListener() {}, removeEventListener() {} })
  mock('navigator', { mediaDevices: { async getUserMedia() { events.push('mic'); if (micDenied) throw new Error('denied'); return stream() } } })
  mock('AudioContext', class { async resume() {} async close() {} createMediaStreamSource() { return { connect() {} } } createBiquadFilter() { return { frequency: {}, connect() {} } } createMediaStreamDestination() { return { stream: stream() } } })
  let pc, ws
  mock('RTCPeerConnection', class {
    constructor() { pc = this; this.iceGatheringState = 'complete'; this.connectionState = 'new' }
    addTrack() {} createDataChannel() {} async createOffer() { return { type: 'offer', sdp: 'offer' } }
    async setLocalDescription(d) { this.localDescription = d } async setRemoteDescription() {}
    close() { this.closed = true }
  })
  mock('Audio', class { pause() {} async play() {} })
  mock('WebSocket', class {
    static CONNECTING = 0; static OPEN = 1
    constructor() { ws = this; this.readyState = 0; this.sent = [] }
    send(s) { this.sent.push(JSON.parse(s)) } close() { this.readyState = 3 }
  })
  mock('fetch', async () => { events.push('admission'); if (offline) throw new TypeError('offline'); return new Response(JSON.stringify({ call_sid: 'call', stream_sid: 'stream', token: 'token' }), { status }) })
  const mod = await import('data:text/javascript;base64,' + Buffer.from(outputText + `\n// ${serial++}`).toString('base64'))
  const render = () => { cursor = 0; return mod.useLiveCall({ hifi: false }) }
  t.after(() => { cleanups.forEach(fn => fn?.()); restores.reverse().forEach(fn => fn()) })
  return { render, events, tracks, get pc() { return pc }, get ws() { return ws } }
}

test('control open does not start the call or timer; audio connected does', async t => {
  const h = await harness(t)
  await h.render().start()
  assert.deepEqual(h.events, ['mic', 'admission'])
  h.ws.readyState = 1; h.ws.onopen()
  assert.equal(h.render().state, 'connecting')
  assert.equal(h.render().startedAt, null)
  assert.equal(h.ws.sent[0].event, 'start')
  h.pc.connectionState = 'connected'; h.pc.onconnectionstatechange()
  assert.equal(h.render().state, 'live')
  const at = h.render().startedAt
  assert.equal(typeof at, 'number')
  h.pc.onconnectionstatechange()
  assert.equal(h.render().startedAt, at)
})

test('denied microphone never requests a session', async t => {
  const h = await harness(t, { micDenied: true })
  await h.render().start()
  assert.deepEqual(h.events, ['mic'])
  assert.equal(h.render().error, 'mic')
  assert.equal(h.render().state, 'idle')
})

for (const [name, options, error] of [['offline', { offline: true }, 'network'], ['service unavailable', { status: 503 }, 'unavailable'], ['refused', { status: 403 }, 'refused']]) {
  test(`${name} releases microphone and returns a recoverable error`, async t => {
    const h = await harness(t, options)
    await h.render().start()
    assert.equal(h.render().error, error)
    assert.equal(h.render().state, 'idle')
    assert.ok(h.tracks.every(t => t.stopped))
  })
}

test('ending a connecting call releases media and ignores late audio events', async t => {
  const h = await harness(t)
  await h.render().start()
  const late = h.pc.onconnectionstatechange
  h.render().stop()
  assert.equal(h.render().state, 'idle')
  assert.ok(h.tracks.every(t => t.stopped))
  h.pc.connectionState = 'connected'; late()
  assert.equal(h.render().state, 'idle')
  assert.equal(h.render().startedAt, null)
})
