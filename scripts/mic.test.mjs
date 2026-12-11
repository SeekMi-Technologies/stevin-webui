import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import test from "node:test"
import ts from "typescript"

const source = await readFile(new URL("../src/lib/mic.ts", import.meta.url), "utf8")
const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext } })
const { DEFAULT_MIC, MIC_KEY, micConstraints, micOptions, pickMic, saveMic, savedMic } = await import("data:text/javascript;base64," + Buffer.from(outputText).toString("base64"))

const devices = [
  { kind: "audioinput", deviceId: "default", label: "Default - Built-in" },
  { kind: "audioinput", deviceId: "usb", label: "USB Mic" },
  { kind: "audioinput", deviceId: "usb", label: "USB Mic" },
  { kind: "audiooutput", deviceId: "spk", label: "Speakers" },
  { kind: "audioinput", deviceId: "", label: "" },
]

test("only real, named inputs are offered, once each", () => {
  assert.deepEqual(micOptions(devices), [{ value: "usb", label: "USB Mic" }])
  assert.deepEqual(micOptions([{ kind: "audioinput", deviceId: "", label: "" }]), [])
})

test("an unplugged microphone falls back to the system default", () => {
  assert.equal(pickMic("usb", devices), "usb")
  assert.equal(pickMic("gone", devices), DEFAULT_MIC)
  assert.equal(pickMic(DEFAULT_MIC, devices), DEFAULT_MIC)
})

test("the chosen device is demanded exactly; the default names none", () => {
  assert.deepEqual(micConstraints("usb", true).deviceId, { exact: "usb" })
  assert.equal("deviceId" in micConstraints(DEFAULT_MIC, true), false)
  assert.equal(micConstraints("usb", false).echoCancellation, false)
})

test("the choice is kept in this browser and survives without storage", () => {
  assert.equal(savedMic(), DEFAULT_MIC)   // no localStorage here at all
  const store = new Map()
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) }
  saveMic("usb")
  assert.equal(store.get(MIC_KEY), "usb")
  assert.equal(savedMic(), "usb")
  saveMic(DEFAULT_MIC)
  assert.equal(store.has(MIC_KEY), false)
  delete globalThis.localStorage
})
