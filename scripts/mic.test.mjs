import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import test from "node:test"
import ts from "typescript"

const source = await readFile(new URL("../src/lib/mic.ts", import.meta.url), "utf8")
const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext } })
const { saveDuck, savedDuck, DUCK_KEY, DEFAULT_MIC, DUCK, MIC_KEY, duckStart, duckStep, micConstraints, micOptions, pickMic, saveMic, savedMic } = await import("data:text/javascript;base64," + Buffer.from(outputText).toString("base64"))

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
  assert.equal(savedDuck(), true)
  saveDuck(false)
  assert.equal(store.get(DUCK_KEY), "off")
  assert.equal(savedDuck(), false)
  saveDuck(true)
  assert.equal(savedDuck(), true)
  delete globalThis.localStorage
  assert.equal(savedDuck(), true)
})

test("Stevin's voice ducks once you have spoken for a moment and returns after you stop", () => {
  let d = duckStart()
  d = duckStep(d, DUCK.level, 1000)
  assert.equal(d.ducked, false)                      // a click is not speech
  d = duckStep(d, 0.2, 1000 + DUCK.attackMs)
  assert.equal(d.ducked, true)
  d = duckStep(d, 0, 2000)
  assert.equal(d.ducked, true)                       // a breath between words holds it
  d = duckStep(d, 0, 2000 + DUCK.releaseMs - 1)
  assert.equal(d.ducked, true)
  d = duckStep(d, 0, 2000 + DUCK.releaseMs)
  assert.equal(d.ducked, false)
  d = duckStep(duckStep(duckStart(), 0.2, 0), 0, 50)
  assert.equal(duckStep(d, 0.2, 100).ducked, false)  // two short noises do not add up
})
