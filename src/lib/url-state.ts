// A list's segment, filters, search, order and page live in the address (?view=available&q=crm&page=2),
// so a reload, Back from a record, or a shared link opens the list as it was left. The address is
// replaced in place: changing a filter adds no history step. A value at its default is left out.
import * as React from "react"

const read = (name: string) => new URLSearchParams(location.search).get(name)

function write(name: string, value: string | null) {
  const params = new URLSearchParams(location.search)
  if (value === null) params.delete(name)
  else params.set(name, value)
  // A record's address keeps its slashes (details=acme/notes), as the router writes it.
  const search = params.toString().replace(/%2F/gi, "/")
  const url = location.pathname + (search ? `?${search}` : "") + location.hash
  if (url === location.pathname + location.search + location.hash) return
  // Safari refuses more than 100 of these in 30 s (fast typing in search); the state still holds.
  try { history.replaceState(history.state, "", url) } catch { /* rate limited */ }
  window.dispatchEvent(new Event(URL_STATE))
}
// Two parts of a page may read the same value (the Library's search and the tab under it).
const URL_STATE = "hl:url-state"

// `allowed` guards a hand-edited or stale link: a value outside it reads as the default.
export function useUrlState(name: string, fallback: string): [string, (next: string) => void]
export function useUrlState<T extends string>(name: string, fallback: T, allowed: readonly T[]): [T, (next: T) => void]
export function useUrlState<T extends string>(name: string, fallback: T, allowed?: readonly T[]): [T, (next: T) => void] {
  const get = React.useCallback((): T => {
    const raw = read(name) as T | null
    return raw === null || (allowed && !allowed.includes(raw)) ? fallback : raw
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `allowed` is a literal list per call site
  }, [name, fallback])
  const [value, setValue] = React.useState(get)
  // Back, Forward and in-app navigation change the address under the list: follow it.
  React.useEffect(() => {
    const on = () => setValue(get())
    window.addEventListener("popstate", on)
    window.addEventListener(URL_STATE, on)
    return () => { window.removeEventListener("popstate", on); window.removeEventListener(URL_STATE, on) }
  }, [get])
  const set = React.useCallback((next: T) => { setValue(next); write(name, next === fallback ? null : next) }, [name, fallback])
  return [value, set]
}

export function parseUrlList(value: string, allowed: readonly string[], aliases: Readonly<Record<string, string>> = {}) {
  if (!value || value === "all") return []
  return [...new Set(value.split(",").map((entry) => aliases[entry.trim()] ?? entry.trim()).filter((entry) => allowed.includes(entry)))]
}

export function serializeUrlList(values: readonly string[], allowed: readonly string[]) {
  return [...new Set(values.filter((value) => allowed.includes(value)))].join(",")
}
