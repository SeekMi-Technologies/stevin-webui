import { useEffect, useRef } from "react"
import { LensRenderer, lensSignal, type LensState } from "@/components/voice-lens-renderer"

export function VoiceLens({ state, label }: { state: LensState; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const mode = useRef(state)
  const wake = useRef<(() => void) | null>(null)
  useEffect(() => { mode.current = state; wake.current?.() }, [state])
  useEffect(() => {
    const element = canvas.current
    if (!element?.getContext("2d")) return
    const orb = new LensRenderer(element, 176)
    const reduced = matchMedia("(prefers-reduced-motion: reduce)")
    let frame = 0, last = performance.now(), elapsed = 0
    let settledAt = last
    const draw = (now: number) => {
      frame = 0
      if (document.hidden) return
      const dt = Math.min(.05, (now-last)/1000)
      if (dt < 1/30 && !orb.reduced) { frame = requestAnimationFrame(draw); return }
      last = now
      elapsed += dt
      orb.update(orb.reduced ? 1 : dt, orb.reduced ? 0 : elapsed, mode.current, lensSignal(mode.current, orb.reduced ? 0 : elapsed))
      const stationary = mode.current === "waiting" || mode.current === "muted" || mode.current === "error"
      if (!orb.reduced && (!stationary || now-settledAt < 1000)) frame = requestAnimationFrame(draw)
    }
    const start = () => {
      cancelAnimationFrame(frame)
      orb.reduced = reduced.matches
      if (orb.reduced) { orb.omega = 0; orb.ang = { x: 0, v: 0 } }
      settledAt = performance.now(); last = settledAt - 34
      draw(settledAt)
    }
    wake.current = start
    const observer = new MutationObserver(start)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] })
    reduced.addEventListener("change", start)
    document.addEventListener("visibilitychange", start)
    start()
    return () => {
      wake.current = null
      cancelAnimationFrame(frame)
      observer.disconnect()
      reduced.removeEventListener("change", start)
      document.removeEventListener("visibilitychange", start)
    }
  }, [])
  return <canvas ref={canvas} role="img" aria-label={label} data-voice-lens={state}
    className="aspect-square h-full max-h-44 max-w-full max-sm:max-h-36 object-contain" />
}
