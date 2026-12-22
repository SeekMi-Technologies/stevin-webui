// Pure call-resource helpers shared by useLiveCall and unit tests: keeps mute intent
// synchronized with the outgoing track before and after track creation, and stops local
// media immediately on hangup without waiting for the control socket to finish closing.

export type TrackLike = {
  enabled: boolean
  stop: () => void
}

export type StreamLike = {
  getTracks: () => TrackLike[]
}

export type AudioContextLike = {
  close: () => Promise<void>
}

export type AudioElementLike = {
  pause: () => void
  srcObject: unknown
}

export type PeerConnectionLike = {
  close: () => void
}

export type TrackAdder<Track extends TrackLike, Stream extends StreamLike> = PeerConnectionLike & {
  addTrack: (track: Track, stream: Stream) => unknown
}

export type WebSocketLike = {
  readyState: number
  onopen: unknown
  onmessage: unknown
  onerror: unknown
  onclose: unknown
  send: (data: string) => void
  close: (code?: number) => void
}

export type CallResources<
  WS extends WebSocketLike = WebSocket,
  PC extends PeerConnectionLike = RTCPeerConnection,
  Ctx extends AudioContextLike = AudioContext,
  Stream extends StreamLike = MediaStream,
  Track extends TrackLike = MediaStreamTrack,
  Audio extends AudioElementLike = HTMLAudioElement,
> = {
  ws?: WS
  pc?: PC
  ctx?: Ctx
  mic?: Stream
  out?: Stream
  track?: Track
  audio?: Audio
  ending?: boolean
  muted?: boolean
}

const WS_CONNECTING = 0
const WS_OPEN = 1

export function applyCallMute(
  call: { muted?: boolean; track?: TrackLike },
  muted: boolean,
): boolean {
  call.muted = muted
  if (call.track) call.track.enabled = !muted
  return muted
}

export function attachCallTrack<
  Track extends TrackLike,
  Stream extends StreamLike,
>(
  call: { muted?: boolean; track?: Track },
  pc: TrackAdder<Track, Stream>,
  track: Track,
  stream: Stream,
): void {
  call.track = track
  track.enabled = !call.muted
  pc.addTrack(track, stream)
}

export function releaseCallMedia(
  call: CallResources<WebSocketLike, PeerConnectionLike, AudioContextLike, StreamLike, TrackLike, AudioElementLike>,
): void {
  try { call.pc?.close() } catch { /* gone */ }
  call.pc = undefined
  if (call.audio) {
    call.audio.pause()
    call.audio.srcObject = null
    call.audio = undefined
  }
  call.out?.getTracks().forEach((t) => { try { t.stop() } catch { /* gone */ } })
  call.out = undefined
  call.mic?.getTracks().forEach((t) => { try { t.stop() } catch { /* gone */ } })
  call.mic = undefined
  if (call.track) {
    try { call.track.stop() } catch { /* gone */ }
    call.track = undefined
  }
  call.ctx?.close().catch(() => {})
  call.ctx = undefined
}

export function releaseCallControl(
  call: CallResources<WebSocketLike, PeerConnectionLike, AudioContextLike, StreamLike, TrackLike, AudioElementLike>,
): void {
  const ws = call.ws
  if (!ws) return
  call.ws = undefined
  ws.onopen = ws.onmessage = ws.onerror = ws.onclose = null
  if (ws.readyState === WS_CONNECTING || ws.readyState === WS_OPEN) {
    try {
      if (ws.readyState === WS_OPEN) ws.send(JSON.stringify({ event: "stop" }))
      ws.close(1000)
    } catch { /* gone */ }
  }
}

export function releaseCallAll(
  call: CallResources<WebSocketLike, PeerConnectionLike, AudioContextLike, StreamLike, TrackLike, AudioElementLike>,
): void {
  releaseCallControl(call)
  releaseCallMedia(call)
}

export function shouldHandleMuteKey(e: { key: string; repeat?: boolean; metaKey?: boolean; ctrlKey?: boolean; altKey?: boolean }): boolean {
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return false
  return e.key === "m" || e.key === "M"
}
