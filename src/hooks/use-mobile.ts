import * as React from "react"

const MOBILE_BREAKPOINT = 768
const QUERY = `(max-width: ${MOBILE_BREAKPOINT - 1}px)`

// Whether the window is phone-wide, kept in step with the media query.
const subscribe = (on: () => void) => {
  const mql = window.matchMedia(QUERY)
  mql.addEventListener("change", on)
  return () => mql.removeEventListener("change", on)
}

export function useIsMobile() {
  return React.useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches, () => false)
}
