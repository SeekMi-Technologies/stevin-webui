// The microphone a call uses. It is this browser's own: the choice is kept in localStorage,
// never sent to core.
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
