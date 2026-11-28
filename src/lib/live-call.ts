// A live voice session with core, the protocol of console/static/live.js:
//   1. POST /api/live/session  → admission {call_sid, stream_sid, token}
//   2. the microphone (telephone band: a 150 Hz high-pass, so hum never holds a turn open),
//      into an RTCPeerConnection with an "oai-events" data channel, ICE gathered in full
//   3. WS /api/live/control (same origin, NO query string — core refuses one), first message
//      {event:"start", call_sid, stream_sid, token, sdp}; core answers {event:"answer", sdp}
//   4. then {event:"transcript", kind, id, text}, {event:"work", op, …}, {event:"stop"}; the page
//      sends {event:"decide", job, choice} and {event:"stop"}
// The socket's Origin must equal core's web_live_origin, which is this page's own origin.
import * as React from "react"

import { restoreSession } from "@/lib/auth-api"
import { DEFAULT_MIC, DUCK, duckStart, duckStep, micConstraints, pickMic, savedDuck, savedMic } from "@/lib/mic"

export type CallState = "idle" | "connecting" | "live" | "ending"
// at: when the line began (its place in the record); seen: when it last changed (the one being said now).
export type Line = {
  key: string; who: "you" | "stevin" | "note"; text: string; at: number; seen?: number
  // A caller line: the id core says it under, and whether pieces may still be added to it.
  utter?: string; open?: boolean
}
export type Job = {
  id: string; title: string; request?: string; state: string; effect?: string; mode?: string
  approval_id?: string; task_id?: string; parent?: string; result?: string; steps: { key: string; text: string; state?: string }[]
  // When it began here, so the record keeps it in order among the lines.
  at: number
  deciding?: "yes" | "no" | ""; error?: string
}
export type CallError = "unavailable" | "refused" | "network" | "mic" | "dropped"

const RATE = 24000
const HIGHPASS_HZ = 150
const CAPTION_PAUSE_MS = 1200
const LEVEL_MS = 40

function iceGathered(pc: RTCPeerConnection): Promise<void> {
  if (pc.iceGatheringState === "complete") return Promise.resolve()
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => { pc.removeEventListener("icegatheringstatechange", on); reject(new Error("ICE timeout")) }, 10000)
    function on() { if (pc.iceGatheringState === "complete") { clearTimeout(timeout); pc.removeEventListener("icegatheringstatechange", on); resolve() } }
    pc.addEventListener("icegatheringstatechange", on)
  })
}

export function useLiveCall({ hifi }: { hifi: boolean }) {
  const [state, setState] = React.useState<CallState>("idle")
  const [error, setError] = React.useState<CallError | null>(null)
  const [lines, setLines] = React.useState<Line[]>([])
  const [jobs, setJobs] = React.useState<Job[]>([])
  const [muted, setMutedState] = React.useState(false)
  const [startedAt, setStartedAt] = React.useState<number | null>(null)
  // The audio path lost its route and the browser is finding another: the call is still on.
  const [unstable, setUnstable] = React.useState(false)
  // One record per call. Every async step and every socket handler checks it is still the
  // current call: a call cancelled mid-startup (the page left while the admission, the
  // microphone prompt or ICE was pending) releases what it got and goes no further, and an
  // old socket can never tear down a newer call.
  type Call = { ws?: WebSocket; pc?: RTCPeerConnection; ctx?: AudioContext; mic?: MediaStream; out?: MediaStream; track?: MediaStreamTrack; audio?: HTMLAudioElement; ending?: boolean; meter?: number }
  const r = React.useRef<Call>({})
  const alive = React.useRef(true)

  const release = React.useCallback((c: Call) => {
    if (c.ws) {
      c.ws.onopen = c.ws.onmessage = c.ws.onerror = c.ws.onclose = null
      if (c.ws.readyState === WebSocket.CONNECTING || c.ws.readyState === WebSocket.OPEN) {
        try { if (c.ws.readyState === WebSocket.OPEN) c.ws.send(JSON.stringify({ event: "stop" })); c.ws.close(1000) } catch { /* gone */ }
      }
    }
    if (c.meter) clearInterval(c.meter)
    try { c.pc?.close() } catch { /* gone */ }
    if (c.audio) { c.audio.pause(); c.audio.srcObject = null }
    c.out?.getTracks().forEach((t) => t.stop())
    c.mic?.getTracks().forEach((t) => t.stop())
    c.ctx?.close().catch(() => {})
  }, [])

  const teardown = React.useCallback((c: Call = r.current) => {
    release(c)
    if (r.current !== c) return
    r.current = {}
    if (!alive.current) return
    setMutedState(false)
    setStartedAt(null)
    setUnstable(false)
    // Only this call's screen could decide these, and core drops them when the call ends.
    // An approval behind a board task stays: the tasks board can still decide it.
    setJobs((all) => all.map((j) => j.state === "confirm" || (j.state === "approval" && !j.task_id)
      ? { ...j, state: "cancelled", approval_id: "", deciding: "", error: "" } : j))
  }, [release])

  const fail = React.useCallback((why: CallError, c: Call = r.current) => {
    if (r.current !== c) { release(c); return }
    teardown(c)
    if (!alive.current) return
    setError(why)
    setState("idle")
  }, [teardown, release])

  // Caller lines arrive as an open, partial pieces, a final text or a drop; Stevin's as pieces
  // of one reply under one id.
  const onTranscript = React.useCallback((kind: string, id: string, text: string) => {
    setLines((all) => {
      if (kind === "caller_open") return all
      if (kind.startsWith("caller") && id) {
        // One caller id can carry several things you said, Stevin answering in between: a pause
        // in the pieces starts a new line here (as core's own console does), so each sits in
        // the record where it was said. The final text then fills only what is still open.
        const now = Date.now()
        const mine = all.filter((l) => l.utter === id)
        if (kind === "caller_drop") return all.filter((l) => l.utter !== id)
        const cur = mine.find((l) => l.open)
        const others = all.filter((l) => l !== cur)
        if (kind === "caller_partial") {
          if (cur && !(cur.text.trim() && now - (cur.seen ?? cur.at) > CAPTION_PAUSE_MS)) return all.map((l) => l === cur ? { ...l, text: l.text + text, seen: now } : l)
          if (!text.trim()) return all
          return [...all.map((l) => l === cur ? { ...l, open: false } : l), { key: `you:${id}:${mine.length}`, who: "you", text, at: now, seen: now, utter: id, open: true }]
        }
        const said = mine.filter((l) => !l.open).map((l) => l.text).join("")
        const closed = (l: Line) => ({ ...l, open: false })
        if (!text.trim()) return others.map((l) => l.utter === id ? closed(l) : l)
        if (said && text.startsWith(said)) {
          const rest = text.slice(said.length)
          if (!rest.trim()) return others.map((l) => l.utter === id ? closed(l) : l)
          return cur ? all.map((l) => l === cur ? { ...l, text: rest, seen: now, open: false } : l.utter === id ? closed(l) : l)
            : [...all.map((l) => l.utter === id ? closed(l) : l), { key: `you:${id}:${mine.length}`, who: "you", text: rest, at: now, seen: now, utter: id, open: false }]
        }
        // The final wording differs from what was shown: one line with the whole of it.
        const first = mine[0]
        if (!first) return [...all, { key: `you:${id}:0`, who: "you", text, at: now, seen: now, utter: id, open: false }]
        return all.filter((l) => l.utter !== id || l === first).map((l) => l === first ? { ...l, text, seen: now, open: false } : l)
      }
      const who = kind === "assistant" ? "stevin" : kind.startsWith("caller") ? "you" : "note"
      const key = who === "note" ? `note:${all.length}` : `${who}:${id || all.length}`
      const i = all.findIndex((l) => l.key === key)
      if (i < 0) return text.trim() ? [...all, { key, who, text, at: Date.now(), seen: Date.now() }] : all
      const prev = all[i]
      const next = kind === "caller" ? text : prev.text + text
      return [...all.slice(0, i), { ...prev, text: next, seen: Date.now() }, ...all.slice(i + 1)]
    })
  }, [])

  const onWork = React.useCallback((msg: { op: string; job?: Record<string, unknown>; job_id?: string; step?: Record<string, unknown>; error?: string }) => {
    setJobs((all) => {
      if (msg.op === "job" && msg.job?.id) {
        const id = String(msg.job.id)
        const i = all.findIndex((j) => j.id === id)
        const data = msg.job as Partial<Job>
        if (i < 0) return [...all, { steps: [], ...data, id, at: Date.now() - (Number((msg.job as { elapsed_ms?: number }).elapsed_ms) || 0), title: String(data.title || data.request || ""), state: String(data.state || "running") }]
        const prev = all[i]
        const changed = data.state !== prev.state || data.approval_id !== prev.approval_id
        return [...all.slice(0, i), { ...prev, ...data, id, at: prev.at, title: String(data.title || prev.title), ...(changed ? { deciding: "", error: "" } : {}) }, ...all.slice(i + 1)]
      }
      if (msg.op === "step" && msg.job_id && msg.step) {
        // core's label: "thinking", else the tool's name (underscores as spaces) · its detail.
        const name = String(msg.step.name || "").replace(/_/g, " ").trim()
        const detail = String(msg.step.detail || "").replace(/_/g, " ").trim()
        const text = msg.step.kind === "thinking" ? "…" : detail ? `${name} · ${detail}` : name
        const step = { key: String(msg.step.key), text, state: msg.step.state ? String(msg.step.state) : undefined }
        return all.map((j) => j.id !== String(msg.job_id) ? j : { ...j, steps: [...j.steps.filter((s) => s.key !== step.key), step] })
      }
      // A turn that only carried a spoken approve or decline: the job it decided shows the outcome.
      if (msg.op === "drop" && msg.job_id) return all.filter((j) => j.id !== String(msg.job_id))
      if (msg.op === "decision" && msg.job_id) return all.map((j) => j.id === String(msg.job_id) ? { ...j, deciding: "", error: msg.error || "" } : j)
      return all
    })
  }, [])

  const start = React.useCallback(async () => {
    release(r.current)
    const c: Call = {}
    r.current = c
    const gone = () => r.current !== c || !alive.current
    setError(null)
    setLines([])
    setJobs([])
    setUnstable(false)
    setState("connecting")
    // The microphone first: a refused one never asks core for a call it cannot use.
    try {
      const plain = !hifi
      // The microphone chosen in settings while it is still there; unplugged, or refused by
      // name, the system default takes the call rather than failing it.
      const want = pickMic(savedMic(), await navigator.mediaDevices.enumerateDevices().catch(() => []))
      try { c.mic = await navigator.mediaDevices.getUserMedia({ audio: micConstraints(want, plain) }) }
      catch (e) { if (want === DEFAULT_MIC) throw e; c.mic = await navigator.mediaDevices.getUserMedia({ audio: micConstraints(DEFAULT_MIC, plain) }) }
      if (gone()) return release(c)
      try { c.ctx = new AudioContext({ sampleRate: RATE, latencyHint: "playback" }) } catch { c.ctx = new AudioContext() }
      await c.ctx.resume()
      const source = c.ctx.createMediaStreamSource(c.mic)
      const low = c.ctx.createBiquadFilter(), lower = c.ctx.createBiquadFilter()
      for (const f of [low, lower]) { f.type = "highpass"; f.frequency.value = HIGHPASS_HZ }
      source.connect(low); low.connect(lower)
      const dest = c.ctx.createMediaStreamDestination()
      lower.connect(dest)
      c.out = dest.stream
      // Stevin's voice gives way as soon as you speak; core stops it a moment later. Only with
      // echo cancellation on: without it the microphone hears Stevin and would duck him for himself.
      if (plain && savedDuck()) {
        const meter = c.ctx.createAnalyser()
        meter.fftSize = 1024
        lower.connect(meter)
        const buf = new Float32Array(meter.fftSize)
        let duck = duckStart()
        c.meter = window.setInterval(() => {
          meter.getFloatTimeDomainData(buf)
          let sum = 0
          for (const v of buf) sum += v * v
          const level = c.track && !c.track.enabled ? 0 : Math.sqrt(sum / buf.length)
          duck = duckStep(duck, level, performance.now())
          if (c.audio) c.audio.volume = duck.ducked ? DUCK.volume : 1
        }, LEVEL_MS)
      }
    } catch { return fail("mic", c) }
    if (gone()) return release(c)
    let admission: { call_sid: string; stream_sid: string; token: string }
    try {
      const admit = () => fetch("/api/live/session", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: "{}" })
      let res = await admit()
      if (res.status === 401 && await restoreSession()) res = await admit()
      if (gone()) return release(c)
      if (res.status === 401) { window.location.assign("/login?next=/live"); return }
      if (!res.ok) return fail(res.status === 503 ? "unavailable" : "refused", c)
      admission = await res.json()
    } catch { return fail("network", c) }
    if (gone()) return release(c)
    try {
      const pc = new RTCPeerConnection()
      c.pc = pc
      c.track = c.out!.getAudioTracks()[0]
      pc.addTrack(c.track, c.out!)
      pc.createDataChannel("oai-events")
      c.audio = new Audio()
      c.audio.autoplay = true
      pc.ontrack = (e) => {
        if (gone()) return
        c.audio!.srcObject = e.streams[0]
        void c.audio!.play().catch(() => {})
      }
      // The call is live once the audio path is up, not when the control socket opens: what is
      // said before that is not heard.
      pc.onconnectionstatechange = () => {
        if (gone()) return
        setUnstable(pc.connectionState === "disconnected")
        if (pc.connectionState === "failed") fail("dropped", c)
        else if (pc.connectionState === "connected" && !c.ending) { setStartedAt((at) => at ?? Date.now()); setState((now) => now === "connecting" ? "live" : now) }
      }
      await pc.setLocalDescription(await pc.createOffer())
      await iceGathered(pc)
    } catch { return fail("dropped", c) }
    if (gone()) return release(c)
    const url = new URL("/api/live/control", window.location.href)
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:"
    const ws = new WebSocket(url.href)
    c.ws = ws
    ws.onopen = () => {
      if (gone()) return
      ws.send(JSON.stringify({ event: "start", call_sid: admission.call_sid, stream_sid: admission.stream_sid, token: admission.token, sdp: c.pc?.localDescription?.sdp ?? "" }))
    }
    ws.onmessage = (e) => {
      if (gone()) return
      let msg: Record<string, unknown>
      try { msg = JSON.parse(String(e.data)) } catch { return }
      if (msg.event === "answer" && typeof msg.sdp === "string") void c.pc?.setRemoteDescription({ type: "answer", sdp: msg.sdp }).catch(() => fail("dropped", c))
      else if (msg.event === "transcript") {
        if (msg.kind === "hangup") { c.ending = true; setState("ending"); return }
        if (typeof msg.text === "string" && msg.kind !== "tool") onTranscript(String(msg.kind), String(msg.id ?? ""), msg.text)
      } else if (msg.event === "work") onWork(msg as never)
      else if (msg.event === "stop") c.ending = true
    }
    ws.onerror = () => { if (!c.ending) fail("dropped", c) }
    ws.onclose = (e) => {
      if (r.current !== c) return
      c.ws = undefined
      if (c.ending || e.code === 1000 || e.code === 1005) { teardown(c); if (alive.current) setState("idle") }
      else fail(e.code === 1008 ? "refused" : "dropped", c)
    }
  }, [hifi, fail, release, teardown, onTranscript, onWork])

  const stop = React.useCallback(() => {
    const c = r.current
    const ws = c.ws
    c.ending = true
    setState("ending")
    if (ws && ws.readyState === WebSocket.OPEN) { ws.send(JSON.stringify({ event: "stop" })); ws.close(1000) }
    else { teardown(c); setState("idle") }
  }, [teardown])

  const setMuted = React.useCallback((on: boolean) => {
    if (r.current.track) r.current.track.enabled = !on
    setMutedState(on)
  }, [])

  // Confirm/Drop for an action the call is asking about; Approve/Reject for one waiting on an
  // approval; Cancel for a running client task. Core takes them only for that job's state.
  const decide = React.useCallback((job: Job, choice: "send" | "drop" | "approved" | "rejected" | "cancel") => {
    const ws = r.current.ws
    if (!ws || ws.readyState !== WebSocket.OPEN) return
    setJobs((all) => all.map((j) => j.id === job.id ? { ...j, deciding: choice === "send" || choice === "approved" ? "yes" : "no", error: "" } : j))
    ws.send(JSON.stringify({ event: "decide", job: job.id, choice }))
  }, [])

  // Leaving the page ends the call, including one still connecting.
  React.useEffect(() => {
    alive.current = true
    // pagehide may be a bfcache freeze, not an unmount: end the call AND reset the UI, so a page
    // restored by Back shows a call you can start, not a dead one still ticking.
    const leave = () => { teardown(r.current); setState("idle") }
    window.addEventListener("pagehide", leave)
    return () => { window.removeEventListener("pagehide", leave); alive.current = false; teardown(r.current) }
  }, [release, teardown])

  return { state, error, lines, jobs, muted, setMuted, start, stop, decide, startedAt, unstable }
}
