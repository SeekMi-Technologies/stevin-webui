// The microphone a call uses and how Stevin's voice gives way when you speak. Both are
// this browser's own: the choice is kept in localStorage, never sent to core.
export const MIC_KEY = "stevin.live.mic"
export const DEFAULT_MIC = "default"

export function savedMic(): string {
  try { return localStorage.getItem(MIC_KEY) || DEFAULT_MIC } catch { return DEFAULT_MIC }
}

export function saveMic(id: string) {
  try { if (id === DEFAULT_MIC) localStorage.removeItem(MIC_KEY); else localStorage.setItem(MIC_KEY, id) } catch { /* private mode */ }
}

type Device = { kind: string; deviceId: string; label: string }

// The inputs to offer. Before permission the browser gives no labels and blank ids: only the default.
export function micOptions(devices: Device[]): { value: string; label: string }[] {
  const seen = new Set<string>()
  return devices.filter((d) => d.kind === "audioinput" && d.deviceId && d.deviceId !== DEFAULT_MIC && d.label && !seen.has(d.deviceId) && seen.add(d.deviceId))
    .map((d) => ({ value: d.deviceId, label: d.label }))
}

// The saved microphone while it is still plugged in, else the system default.
export function pickMic(saved: string, devices: Device[]): string {
  return micOptions(devices).some((o) => o.value === saved) ? saved : DEFAULT_MIC
}

export function micConstraints(id: string, plain: boolean): MediaTrackConstraints {
  return { channelCount: 1, noiseSuppression: plain, autoGainControl: plain, echoCancellation: plain, ...(id === DEFAULT_MIC ? {} : { deviceId: { exact: id } }) }
}

export const DUCK_KEY = "stevin.live.duck"
// On unless turned off in settings.
export function savedDuck(): boolean {
  try { return localStorage.getItem(DUCK_KEY) !== "off" } catch { return true }
}
export function saveDuck(on: boolean) {
  try { if (on) localStorage.removeItem(DUCK_KEY); else localStorage.setItem(DUCK_KEY, "off") } catch { /* private mode */ }
}

// Stevin's voice drops the moment you speak, before core has heard enough to stop it, and
// comes back once you have been quiet. `level` is the microphone's RMS (0..1).
export const DUCK = { level: 0.04, attackMs: 120, releaseMs: 600, volume: 0.15 }
export type Duck = { loudSince: number | null; quietSince: number | null; ducked: boolean }
export const duckStart = (): Duck => ({ loudSince: null, quietSince: null, ducked: false })

export function duckStep(d: Duck, level: number, now: number): Duck {
  if (level >= DUCK.level) {
    const loudSince = d.loudSince ?? now
    return { loudSince, quietSince: null, ducked: d.ducked || now - loudSince >= DUCK.attackMs }
  }
  const quietSince = d.quietSince ?? now
  return { loudSince: null, quietSince, ducked: d.ducked && now - quietSince < DUCK.releaseMs }
}
