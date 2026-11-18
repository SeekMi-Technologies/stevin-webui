// Path routing for the console. The webui runs as a sidecar on the org's host, so its
// addresses are the same paths core's own pages use (/people, /mcps/41, /login?next=…): a
// redirect core sends (401 → /login, Stripe → /usage, MCP OAuth → /mcps/{id}) lands on the
// right page here. A route is the path without its leading slash; "/" is the activity page.

// Paths Traefik sends to core, never to this app. A link to one is a full page load.
const CORE_PATH = /^\/(api|auth|webhook|static|docs)(\/|$)|^\/(openapi\.json|healthz|readyz|version)$|^\/mcps\/(oauth\/callback|[^/]+\/authorize)$|^\/live\/manifest\.webmanifest$/

export function isCorePath(pathname: string): boolean {
  return CORE_PATH.test(pathname)
}

// The route a URL shows. A legacy hash address (#people, /automations#/41) still opens its page.
export function routeOf(pathname: string, hash = ""): string {
  const path = pathname.replace(/^\/+|\/+$/g, "").replace(/^plugins(?=\/|$)/, "integrations")
  const legacy = hash.replace(/^#\/?/, "")
  if (legacy && !path) return legacy.replace(/^plugins(?=\/|$)/, "integrations")
  // Core's own pages address a record as /<page>#/<id> (the agent still links that way).
  if (/^#\//.test(hash) && legacy && !path.includes("/")) return `${path}/${legacy}`
  return path || "activity"
}

export function pathOf(route: string): string {
  const clean = route.replace(/^[#/]+/, "").replace(/^integrations(?=\/|$)/, "plugins")
  return clean === "activity" || clean === "" ? "/" : `/${clean}`
}

// Rewrite old page paths and legacy hash addresses, keeping ordinary in-page anchors.
export function canonicalUrl(pathname: string, search: string, hash: string): string | null {
  const legacy = hash.replace(/^#\/?/, "")
  const path = pathname.replace(/^\/+|\/+$/g, "")
  if (legacy && (!path || (/^#\//.test(hash) && !path.includes("/")))) {
    return pathOf(routeOf(pathname, hash)) + search
  }
  const canonicalPath = pathname.replace(/^\/integrations(?=\/|$)/, "/plugins")
  return canonicalPath !== pathname ? canonicalPath + search + hash : null
}

// Go to a route without a page load. The shell listens for the event and runs the same
// navigation guard Back and Forward go through.
// `search` carries a query string along (a list's filters, kept while one of its records is open).
export function navigate(route: string, { replace = false, search = "", state = null }: { replace?: boolean; search?: string; state?: Record<string, unknown> | null } = {}) {
  const url = pathOf(route) + search
  if (replace) history.replaceState(history.state, "", url)
  else history.pushState(state, "", url)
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
      history.pushState(null, "", url.pathname + url.search + url.hash)
      window.dispatchEvent(new PopStateEvent("popstate", { state: history.state }))
    } else navigate(routeOf(url.pathname))
  }
  root.addEventListener("click", on)
  return () => root.removeEventListener("click", on)
}
