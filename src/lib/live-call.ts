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

export type CallState = "idle" | "connecting" | "live" | "ending"
export type Line = { key: string; who: "you" | "stevin" | "note"; text: string; at: number }
export type Job = {
  id: string; title: string; request?: string; state: string; effect?: string; mode?: string
  approval_id?: string; parent?: string; steps: { key: string; text: string; state?: string }[]
  // When it began here, so the record keeps it in order among the lines.
  at: number
  deciding?: "yes" | "no" | ""; error?: string
}
export type CallError = "unavailable" | "refused" | "mic" | "dropped"

const RATE = 24000
const HIGHPASS_HZ = 150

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
  const [speaking, setSpeaking] = React.useState(false)
  const r = React.useRef<{ ws?: WebSocket; pc?: RTCPeerConnection; ctx?: AudioContext; mic?: MediaStream; out?: MediaStream; track?: MediaStreamTrack; audio?: HTMLAudioElement; meter?: AnalyserNode; level?: number; ending?: boolean }>({})

  const teardown = React.useCallback(() => {
    const c = r.current
    if (c.level) clearInterval(c.level)
    try { c.pc?.close() } catch { /* gone */ }
    if (c.audio) { c.audio.pause(); c.audio.srcObject = null }
    c.out?.getTracks().forEach((t) => t.stop())
    c.mic?.getTracks().forEach((t) => t.stop())
    c.ctx?.close().catch(() => {})
    r.current = { ending: c.ending }
    setSpeaking(false)
    setMutedState(false)
  }, [])

  const fail = React.useCallback((why: CallError) => { teardown(); setError(why); setState("idle") }, [teardown])

  // Caller lines arrive as an open, partial pieces, a final text or a drop; Stevin's as pieces
  // of one reply under one id.
  const onTranscript = React.useCallback((kind: string, id: string, text: string) => {
    setLines((all) => {
      if (kind === "caller_drop") return all.filter((l) => l.key !== `you:${id}`)
      if (kind === "caller_open") return all
      const who = kind === "assistant" ? "stevin" : kind.startsWith("caller") ? "you" : "note"
      const key = who === "note" ? `note:${all.length}` : `${who}:${id || all.length}`
      const i = all.findIndex((l) => l.key === key)
      if (i < 0) return text.trim() ? [...all, { key, who, text, at: Date.now() }] : all
      const prev = all[i]
      const next = kind === "caller" ? text : prev.text + text
      return [...all.slice(0, i), { ...prev, text: next }, ...all.slice(i + 1)]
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
      if (msg.op === "decision" && msg.job_id) return all.map((j) => j.id === String(msg.job_id) ? { ...j, deciding: "", error: msg.error || "" } : j)
      return all
    })
  }, [])

  const start = React.useCallback(async () => {
    setError(null)
    setLines([])
    setJobs([])
    setState("connecting")
    r.current.ending = false
    let admission: { call_sid: string; stream_sid: string; token: string }
    try {
      const res = await fetch("/api/live/session", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: "{}" })
      if (res.status === 401) { window.location.assign("/login?next=/live"); return }
      if (!res.ok) return fail(res.status === 503 ? "unavailable" : "refused")
      admission = await res.json()
    } catch { return fail("refused") }
    const c = r.current
    try {
      const plain = !hifi
      c.mic = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, noiseSuppression: plain, autoGainControl: plain, echoCancellation: plain } })
      try { c.ctx = new AudioContext({ sampleRate: RATE, latencyHint: "playback" }) } catch { c.ctx = new AudioContext() }
      await c.ctx.resume()
      const source = c.ctx.createMediaStreamSource(c.mic)
      const low = c.ctx.createBiquadFilter(), lower = c.ctx.createBiquadFilter()
      for (const f of [low, lower]) { f.type = "highpass"; f.frequency.value = HIGHPASS_HZ }
      source.connect(low); low.connect(lower)
      const dest = c.ctx.createMediaStreamDestination()
      lower.connect(dest)
      c.out = dest.stream
      c.meter = c.ctx.createAnalyser(); c.meter.fftSize = 512
    } catch { return fail("mic") }
    try {
      const pc = new RTCPeerConnection()
      c.pc = pc
      c.track = c.out!.getAudioTracks()[0]
      pc.addTrack(c.track, c.out!)
      pc.createDataChannel("oai-events")
      c.audio = new Audio()
      c.audio.autoplay = true
      pc.ontrack = (e) => {
        c.audio!.srcObject = e.streams[0]
        try { c.ctx!.createMediaStreamSource(e.streams[0]).connect(c.meter!) } catch { /* no level */ }
        void c.audio!.play().catch(() => {})
      }
      pc.onconnectionstatechange = () => { if (pc.connectionState === "failed") fail("dropped") }
      await pc.setLocalDescription(await pc.createOffer())
      await iceGathered(pc)
    } catch { return fail("dropped") }
    // Who is talking, for the voice's motion: Stevin's level from the remote track.
    const buf = new Uint8Array(512)
    c.level = window.setInterval(() => {
      if (!c.meter) return
      c.meter.getByteTimeDomainData(buf)
      let peak = 0
      for (const v of buf) peak = Math.max(peak, Math.abs(v - 128))
      setSpeaking(peak > 6)
    }, 120)
    const url = new URL("/api/live/control", window.location.href)
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:"
    const ws = new WebSocket(url.href)
    c.ws = ws
    ws.onopen = () => {
      ws.send(JSON.stringify({ event: "start", call_sid: admission.call_sid, stream_sid: admission.stream_sid, token: admission.token, sdp: c.pc?.localDescription?.sdp ?? "" }))
      setStartedAt(Date.now())
      setState("live")
    }
    ws.onmessage = (e) => {
      let msg: Record<string, unknown>
      try { msg = JSON.parse(String(e.data)) } catch { return }
      if (msg.event === "answer" && typeof msg.sdp === "string") void c.pc?.setRemoteDescription({ type: "answer", sdp: msg.sdp }).catch(() => fail("dropped"))
      else if (msg.event === "transcript") {
        if (msg.kind === "hangup") { r.current.ending = true; setState("ending"); return }
        if (typeof msg.text === "string" && msg.kind !== "tool") onTranscript(String(msg.kind), String(msg.id ?? ""), msg.text)
      } else if (msg.event === "work") onWork(msg as never)
      else if (msg.event === "stop") r.current.ending = true
    }
    ws.onerror = () => { if (!r.current.ending) fail("dropped") }
    ws.onclose = (e) => {
      const ending = r.current.ending
      teardown()
      setStartedAt(null)
      if (ending || e.code === 1000 || e.code === 1005) setState("idle")
      else fail(e.code === 1008 ? "refused" : "dropped")
    }
  }, [hifi, fail, teardown, onTranscript, onWork])

  const stop = React.useCallback(() => {
    const ws = r.current.ws
    r.current.ending = true
    setState("ending")
    if (ws && ws.readyState === WebSocket.OPEN) { ws.send(JSON.stringify({ event: "stop" })); ws.close(1000) }
    else { teardown(); setState("idle") }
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

  React.useEffect(() => {
    const leave = () => { if (r.current.ws) stop() }
    window.addEventListener("pagehide", leave)
    return () => { window.removeEventListener("pagehide", leave); leave() }
  }, [stop])

  return { state, error, lines, jobs, muted, setMuted, start, stop, decide, startedAt, speaking }
}
