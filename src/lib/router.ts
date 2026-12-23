// Path routing for the console. The webui runs as a sidecar on the org's host, so its
// addresses are the same paths core's own pages use (/automations, /login?next=…): a redirect core
// sends (401 → /login, Stripe → /usage, MCP OAuth → /mcps/{id}) lands on the right page here.
// A route is the path without its leading slash; "/" is the new chat page.
//
// 插件 (Plugins) is the exception: 插件, 技能 and MCP share /plugins, the list in ?tab= and an open
// record in &details= (/plugins?tab=mcps&details=41). Their routes stay integrations/<id>,
// skills/<publisher>/<name>, mcps/<id>; old paths (/explore, /customize, /integrations, /skills, /mcps) rewrite here.

// Paths Traefik sends to core, never to this app. A link to one is a full page load.
const CORE_PATH = /^\/(api|auth|webhook|static|docs)(\/|$)|^\/(openapi\.json|healthz|readyz|version)$|^\/mcps\/(oauth\/callback|[^/]+\/authorize)$|^\/live\/manifest\.webmanifest$/

const CUSTOMIZE_TABS = { integrations: "plugins", skills: "skills", mcps: "mcps" } as const
const CUSTOMIZE_PAGES = { plugins: "integrations", skills: "skills", mcps: "mcps" } as const

export function isCorePath(pathname: string): boolean {
  return CORE_PATH.test(pathname)
}

// A page whose address is not its route: core names the page (its nav id, its own links) one
// way, the console shows it under another. 成员 is Members at /members; core says people.
const PAGE_PATHS: Record<string, string> = { people: "members" }

function cleanRoute(route: string): string {
  return route
    .replace(/^[#/]+/, "")
    .replace(/^(?:customize|explore)(?=\/|$)/, "plugins")
    .replace(/^plugins\//, "integrations/")
    .replace(/^members(?=\/|$)/, "people")
}

function searchParams(search: string): URLSearchParams {
  return new URLSearchParams(search.replace(/^\?/, ""))
}

function withSearch(path: string, search: string): string {
  if (!search || search === "?") return path
  return path + (search.startsWith("?") ? search : `?${search}`)
}

function plainPath(route: string): string {
  if (route === "new" || route === "") return "/"
  const [page, ...rest] = route.split("/")
  return `/${[PAGE_PATHS[page] ?? page, ...rest].join("/")}`
}

// The route a URL shows. A legacy hash address (#people, /automations#/41) still opens its page.
export function routeOf(pathname: string, hash = "", search = ""): string {
  const path = cleanRoute(pathname.replace(/^\/+|\/+$/g, ""))
  if (path === "plugins") {
    const params = searchParams(search)
    const legacyDetails = /^#\/(.+)$/.exec(hash)?.[1]
    const tab = params.get("tab") ?? (legacyDetails ? "plugins" : null)
    if (!tab || !Object.prototype.hasOwnProperty.call(CUSTOMIZE_PAGES, tab)) return "plugins"
    const page = CUSTOMIZE_PAGES[tab as keyof typeof CUSTOMIZE_PAGES]
    const details = params.get("details") || legacyDetails
    return details ? `${page}/${details}` : page
  }
  const legacy = cleanRoute(hash.replace(/^#\/?/, ""))
  if (legacy && !path) return legacy
  // Core's own pages address a record as /<page>#/<id> (the agent still links that way).
  if (/^#\//.test(hash) && legacy && !path.includes("/")) return `${path}/${legacy}`
  return path || "new"
}

// Full address for a route, retaining non-routing query state supplied by the caller.
export function urlOf(route: string, search = ""): string {
  const clean = cleanRoute(route)
  if (clean === "plugins") return withSearch("/plugins", search)

  const [page, ...rest] = clean.split("/")
  const tab = Object.prototype.hasOwnProperty.call(CUSTOMIZE_TABS, page)
    ? CUSTOMIZE_TABS[page as keyof typeof CUSTOMIZE_TABS]
    : undefined
  if (tab) {
    const params = searchParams(search)
    params.delete("tab")
    params.delete("details")
    const query = [`tab=${tab}`]
    const details = rest.join("/")
    if (details) query.push(`details=${encodeURIComponent(details).replace(/%2F/g, "/")}`)
    const remaining = params.toString()
    return `/plugins?${query.join("&")}${remaining ? `&${remaining}` : ""}`
  }
  return withSearch(plainPath(clean), search)
}

export function pathOf(route: string): string {
  const clean = cleanRoute(route)
  const page = clean.split("/")[0]
  if (clean === "plugins" || Object.prototype.hasOwnProperty.call(CUSTOMIZE_TABS, page)) return urlOf(clean)
  return plainPath(clean)
}

// A stable key for the current item in a list, independent of URL encoding and query ordering.
export function normalizedRouteUrl(url: string): string {
  const parsed = new URL(url, "http://stevin.local")
  const route = routeOf(parsed.pathname, parsed.hash, parsed.search)
  const params = [...parsed.searchParams.entries()]
    .filter(([name]) => name !== "tab" && name !== "details")
    .sort(([a, av], [b, bv]) => a.localeCompare(b) || av.localeCompare(bv))
  const search = new URLSearchParams(params).toString()
  return route + (search ? `?${search}` : "")
}

// A list's filters under the names they had before they matched the page's own words:
// ?view=discover is ?view=available (?view=yours was the default, and is now left out), and
// 成员's ?acct=account|roster is ?account=yes|no.
function currentSearch(search: string): string {
  const params = searchParams(search)
  const view = params.get("view")
  const acct = params.get("acct")
  if (view !== "discover" && view !== "yours" && acct === null) return search
  if (view === "discover") params.set("view", "available")
  else if (view === "yours") params.delete("view")
  if (acct !== null) {
    params.delete("acct")
    if (acct === "account") params.set("account", "yes")
    else if (acct === "roster") params.set("account", "no")
  }
  const next = params.toString().replace(/%2F/gi, "/")
  return next ? `?${next}` : ""
}

// Rewrite old page paths, legacy hash addresses and old filter names, keeping ordinary in-page
// anchors. null: the address is already the one to show.
export function canonicalUrl(pathname: string, search: string, hash: string): string | null {
  if (isCorePath(pathname)) return null
  const now = currentSearch(search)
  return canonicalPage(pathname, now, hash) ?? (now !== search ? pathname + now + hash : null)
}

function canonicalPage(pathname: string, search: string, hash: string): string | null {
  const path = pathname.replace(/^\/+|\/+$/g, "")
  if (path === "plugins") {
    const route = routeOf(pathname, hash, search)
    return /^#\/.+/.test(hash) && route !== "plugins" ? urlOf(route, search) : null
  }
  if (path === "explore" || path === "customize") return urlOf(routeOf(pathname, hash, search), search) + hash

  const legacyHash = !!hash.replace(/^#\/?/, "") &&
    (!path || (/^#\//.test(hash) && !path.includes("/")))
  const route = routeOf(pathname, hash, search)
  const page = route.split("/")[0]
  const pathPage = cleanRoute(path).split("/")[0]
  if (Object.prototype.hasOwnProperty.call(CUSTOMIZE_TABS, page) &&
    (Object.prototype.hasOwnProperty.call(CUSTOMIZE_TABS, pathPage) || (!path && legacyHash))) {
    return urlOf(route, search) + (legacyHash ? "" : hash)
  }
  if (legacyHash) return urlOf(route, search)
  // An old path of a renamed page (/people → /members).
  if (Object.hasOwn(PAGE_PATHS, path.split("/")[0])) return urlOf(route, search) + hash
  return null
}

// A page's segment and filters as they stood when it was left (?kind=transcript), so ← on a
// record opened from it returns to the list as it was. Kept for the tab.
const LEFT = "stevin-left:"
function rememberSearch() {
  // 插件 keeps an open record in the same address: only the list itself is worth going back to.
  if (searchParams(location.search).has("details")) return
  try { sessionStorage.setItem(LEFT + location.pathname, location.search) } catch { /* private mode */ }
}
export function returnPath(path: string, fallbackSearch = ""): string {
  if (path.includes("?")) return path
  try { return path + (sessionStorage.getItem(LEFT + path) ?? fallbackSearch) } catch { return path + fallbackSearch }
}

// Go to a route without a page load. The shell listens for the event and runs the same
// navigation guard Back and Forward go through.
// `search` carries a list's filters while one of its records is open.
export function navigate(route: string, { replace = false, search = "", state = null }: { replace?: boolean; search?: string; state?: Record<string, unknown> | null } = {}) {
  const url = urlOf(route, search)
  if (replace) history.replaceState(history.state, "", url)
  else { rememberSearch(); history.pushState(state, "", url) }
  window.dispatchEvent(new PopStateEvent("popstate", { state: history.state }))
}

// Same-origin <a href="/…"> clicks become in-app navigations; core paths, downloads, new tabs
// and modified clicks keep the browser's own behaviour.
export function interceptLinks(root: Document = document): () => void {
  const on = (e: MouseEvent) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    const a = (e.target as Element | null)?.closest?.("a")
    if (!a || a.hasAttribute("download") || (a.target && a.target !== "_self")) return
    const raw = a.getAttribute("href")
    if (!raw || raw === "#" || !raw.startsWith("/") || raw.startsWith("//")) return
    const url = new URL(raw, location.origin)
    if (url.origin !== location.origin || isCorePath(url.pathname)) return
    e.preventDefault()
    if (url.search || url.hash) {
      rememberSearch()
      history.pushState(null, "", url.pathname + url.search + url.hash)
      window.dispatchEvent(new PopStateEvent("popstate", { state: history.state }))
    } else navigate(routeOf(url.pathname, url.hash, url.search))
  }
  root.addEventListener("click", on)
  return () => root.removeEventListener("click", on)
}
