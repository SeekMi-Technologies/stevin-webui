// Logos in a list or a page's head: the tile, the image and its fallback.
import * as React from "react"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { cn } from "@/lib/utils"
import type { SimpleIcon } from "simple-icons"

// A catalogue's tile: 36 square, the controls' 8px corner. A logo stands on the page with no ground
// of its own; an icon or an initial keeps a quiet tile. `framed`
// (a detail page's head) keeps the tile around a logo too.
export function LogoTile({ children, className, size = "default", framed = false }: { children: React.ReactNode; className?: string; size?: "sm" | "default" | "lg"; framed?: boolean }) {
  return (
    <Avatar className={cn(
      "rounded-lg after:rounded-[inherit] after:mix-blend-normal",
      framed
        ? "bg-background after:border-border dark:bg-background dark:after:border-border"
        : "bg-muted after:border-border has-[[data-logo]]:bg-transparent! has-[[data-logo]]:after:border-transparent!",
      size === "sm" ? "size-6 rounded-md" : size === "lg" ? "size-12 rounded-xl" : "size-9", className)}><AvatarFallback className={cn("rounded-[inherit] bg-transparent font-medium text-muted-foreground", size === "sm" ? "text-xs [&_svg:not([data-logo])]:size-3.5" : size === "lg" ? "text-base [&_svg:not([data-logo])]:size-5" : "text-sm [&_svg:not([data-logo])]:size-4")}>{children}</AvatarFallback></Avatar>
  )
}

const LOGO_SIZE = { sm: "size-[18px]", default: "size-7", lg: "size-7" } as const

// A simple-icons mark in its brand colour; a near-black one (GitHub, Notion) takes the text
// colour in the dark theme.
export function LogoBrand({ icon, size = "default" }: { icon: SimpleIcon; size?: "sm" | "default" | "lg" }) {
  return <svg aria-hidden="true" data-logo="" viewBox="0 0 24 24" fill="currentColor" focusable="false" className={cn(LOGO_SIZE[size], "text-[color:var(--logo-brand-color)]", isDarkBrand(icon.hex) && "dark:text-foreground")} style={{ "--logo-brand-color": `#${icon.hex}` } as React.CSSProperties}><path d={icon.path} /></svg>
}

const darkBrands = new Map<string, boolean>()
function isDarkBrand(hex: string) {
  const cached = darkBrands.get(hex)
  if (cached !== undefined) return cached
  const linear = [0, 2, 4].map((start) => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  const isDark = 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2] < 0.05
  darkBrands.set(hex, isDark)
  return isDark
}

// Whether a logo image is one flat near-black (or near-white) mark, read from its pixels: such a
// mark is inverted on the ground it would vanish into. An image from another origin that does
// not allow reading (no CORS header) stays "mixed" and is shown as it is.
type LogoTone = "dark" | "light" | "mixed"
const logoTones = new Map<string, LogoTone>()
function readLogoTone(img: HTMLImageElement): LogoTone {
  try {
    const n = 32
    const canvas = document.createElement("canvas")
    canvas.width = canvas.height = n
    const ctx = canvas.getContext("2d", { willReadFrequently: true })
    if (!ctx) return "mixed"
    ctx.drawImage(img, 0, 0, n, n)
    const px = ctx.getImageData(0, 0, n, n).data
    let total = 0, dark = 0, light = 0, clear = 0
    for (let i = 0; i < px.length; i += 4) {
      const alpha = px[i + 3] / 255
      if (alpha < 0.1) { clear++; continue }
      const lum = (0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255
      total += alpha
      if (lum < 0.22) dark += alpha
      else if (lum > 0.85) light += alpha
    }
    if (!total) return "mixed"
    if (dark / total > 0.92) return "dark"
    // A white mark only counts on a see-through ground: an opaque white square is a tile, not a mark.
    if (light / total > 0.92 && clear > n) return "light"
    return "mixed"
  } catch {
    return "mixed"
  }
}
function useLogoTone(src?: string | null) {
  const [, bump] = React.useReducer((n: number) => n + 1, 0)
  React.useEffect(() => {
    if (!src || logoTones.has(src)) return
    let live = true
    const probe = new Image()
    // Same-origin images are readable as they are; another origin's needs its CORS consent.
    if (new URL(src, location.href).origin !== location.origin) probe.crossOrigin = "anonymous"
    probe.onload = () => { logoTones.set(src, readLogoTone(probe)); if (live) bump() }
    probe.onerror = () => { logoTones.set(src, "mixed") }
    probe.src = src
    return () => { live = false }
  }, [src])
  return src ? logoTones.get(src) : undefined
}

// A logo image that may be slow or never load (an MCP's logo is its vendor's favicon, on a host
// we don't run): the fallback stands in the tile from the first paint, and the image takes its
// place only once it has arrived, so a tile is never blank while a far host answers. What a URL
// came to is kept for the session: the list and the detail page ask once, a dead one is not asked
// again.
const BAD_LOGO_KEY = "stevin-logo-bad"
const BAD_LOGO_TTL = 24 * 60 * 60 * 1000
const BAD_LOGO_LIMIT = 200
function readBadLogos(): Map<string, number> {
  try {
    const saved = JSON.parse(localStorage.getItem(BAD_LOGO_KEY) ?? "{}") as Record<string, unknown>
    const now = Date.now()
    const entries = Object.entries(saved)
      .filter((entry): entry is [string, number] => typeof entry[1] === "number" && Number.isFinite(entry[1]) && entry[1] <= now && now - entry[1] < BAD_LOGO_TTL)
      .sort((a, b) => a[1] - b[1])
      .slice(-BAD_LOGO_LIMIT)
    return new Map(entries)
  } catch {
    return new Map()
  }
}
export const badLogos = readBadLogos()
export const logoLoads = new Map<string, "ok" | "bad">()

function recordBadLogo(url: string) {
  const now = Date.now()
  logoLoads.set(url, "bad")
  badLogos.set(url, now)
  for (const [savedUrl, at] of badLogos) {
    if (now - at >= BAD_LOGO_TTL) badLogos.delete(savedUrl)
  }
  if (badLogos.size > BAD_LOGO_LIMIT) {
    const oldest = [...badLogos.entries()].sort((a, b) => a[1] - b[1]).slice(0, badLogos.size - BAD_LOGO_LIMIT)
    for (const [savedUrl] of oldest) badLogos.delete(savedUrl)
  }
  try {
    localStorage.setItem(BAD_LOGO_KEY, JSON.stringify(Object.fromEntries(badLogos)))
  } catch { /* ignore */ }
}
// How long an image may take before the fallback shows: one that is cached or near arrives first,
// and its tile goes from empty to the logo without a letter flashing in between.
const LOGO_GRACE = 250
function useLogoLoad(src?: string | null): "ok" | "bad" | "wait" | "slow" {
  const [slow, setSlow] = React.useState<string>()
  const [, bump] = React.useReducer((n: number) => n + 1, 0)
  React.useLayoutEffect(() => {
    if (!src || logoLoads.has(src)) return
    let live = true
    const probe = new Image()
    probe.decoding = "async"
    probe.onload = () => { logoLoads.set(src, "ok"); if (live) bump() }
    probe.onerror = () => { recordBadLogo(src); if (live) bump() }
    probe.src = src
    // Already in the browser's memory: there before the first paint.
    if (probe.complete && probe.naturalWidth) { logoLoads.set(src, "ok"); bump(); return }
    const timer = window.setTimeout(() => { if (live) setSlow(src) }, LOGO_GRACE)
    return () => { live = false; window.clearTimeout(timer) }
  }, [src])
  if (!src) return "bad"
  return logoLoads.get(src) ?? (slow === src ? "slow" : "wait")
}

export function LogoImg({ src, fallback, size = "default" }: { src?: string | null; fallback: React.ReactNode; size?: "sm" | "default" | "lg" }) {
  const [failed, setFailed] = React.useState<string>()
  const load = useLogoLoad(src)
  const loaded = load === "ok" && failed !== src
  const tone = useLogoTone(loaded ? src : undefined)
  if (load === "wait") return null
  if (!src || !loaded) return <>{fallback}</>
  return <img data-logo="" src={src} alt="" decoding="async" className={cn(LOGO_SIZE[size], "object-contain", tone === "dark" && "dark:invert", tone === "light" && "invert dark:invert-0")} onError={() => { recordBadLogo(src); setFailed(src) }} />
}
