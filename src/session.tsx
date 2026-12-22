import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query"
import * as React from "react"

import { openSettings } from "@/lib/settings-route"
import { api, type Me } from "@/lib/api"
import { ErrorPage } from "@/pages/status"
import { isLiveAuth, isSigningOut, logoutGeneration, onLogoutFailed, onLogoutGenerationChange } from "@/lib/auth-api"
import { clearCachedMe, readCachedMe, writeCachedMeIfFresh } from "@/lib/me-cache"
import { clearCachedSidebarSessions } from "@/lib/sessions-cache"
import { tr } from "@/i18n"

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (count, error) =>
        count < 2 &&
        !(error as { status?: number }).status &&
        (error as { name?: string }).name !== "StaleSessionError",
      refetchOnWindowFocus: false,
      gcTime: 30 * 60_000,
    },
  },
})

// Ask core ahead of a click (a row under the pointer or the focus), so the page it opens usually
// has its answer and shows no skeleton. An answer under 15s old is not asked for again.
export function warm(q: { queryKey: readonly unknown[]; queryFn: () => Promise<unknown> }) {
  void queryClient.prefetchQuery({ ...q, staleTime: 15_000 })
}

// The demo build's "you": the same shape /api/me returns, everything visible.
const DEMO_ME: Me = {
  user: { id: "demo", role: "owner", email: "siyuan@kuei.ai", name: tr("陈思远"), must_change_password: false, timezone: null },
  auth_enabled: false,
  scopes: {},
  features: { live: true },
  nav: [],
  plan_name: "Pro",
  org_name: "Kuei",
  org_timezone: null,
  default_timezone: "America/Los_Angeles",
  lang: "zh",
  build: "demo",
}

// Placeholder while a cold first visit has no cached /api/me yet: all permissions and nav are
// empty so nothing unauthorised renders or fires until core answers.
const PENDING_ME: Me = {
  user: { id: "", role: "", email: null, name: null, must_change_password: false, timezone: null },
  auth_enabled: true,
  scopes: {},
  features: { live: false },
  nav: [],
  plan_name: null,
  org_name: null,
  org_timezone: null,
  default_timezone: "UTC",
  lang: "zh",
  build: "",
}

type Session = { me: Me; live: boolean; ready: boolean; can: (permission: string) => boolean; visible: (page: string) => boolean }
const Context = React.createContext<Session | null>(null)

export function useSession(): Session {
  return React.useContext(Context)!
}

function sessionFor(me: Me, live: boolean, ready: boolean): Session {
  const pages = new Set(me.nav.flatMap((group) => group.items.map((item) => item.id)))
  return {
    me,
    live,
    ready,
    // An unscoped permission answers all or none; a scoped one is usable at own or wider.
    can: (permission) => !live || (ready && (me.scopes[permission] ?? "none") !== "none"),
    visible: (page) => !live || (ready && (pages.has(page) || (page === "audit" && pages.has("permissions")) || ((page === "sessions" || page === "new") && (me.scopes["sessions:read"] ?? "none") !== "none"))),
  }
}

// The shell draws immediately. On returning visits the cached /api/me lets the active page's
// queries fire in parallel with /api/me; on a cold first visit the shell renders with skeleton
// nav/body until /api/me answers (or its 401 redirects to /login?next=<here>).
function LiveSession({ children }: { children: React.ReactNode }) {
  const [generation, setGeneration] = React.useState(() => logoutGeneration())
  const cached = React.useMemo<Me | undefined>(() => readCachedMe(generation), [generation])

  React.useEffect(() => {
    return onLogoutGenerationChange(() => {
      clearCachedMe()
      clearCachedSidebarSessions()
      void queryClient.cancelQueries()
      queryClient.clear()
      setGeneration(logoutGeneration())
    })
  }, [])
  React.useEffect(() => onLogoutFailed(() => { void queryClient.invalidateQueries({ queryKey: ["me"] }) }), [])

  const { data, error } = useQuery({
    queryKey: ["me", generation],
    queryFn: async () => {
      const startedGeneration = generation
      const me = await api<Me>("/api/me")
      if (!writeCachedMeIfFresh(me, startedGeneration, logoutGeneration, isSigningOut)) {
        const stale = new Error("Stale session response")
        stale.name = "StaleSessionError"
        throw stale
      }
      return me
    },
    initialData: cached,
    initialDataUpdatedAt: cached ? 0 : undefined,
    staleTime: 60_000,
  })
  // A seeded password must be changed before anything else (core's own pages force /account).
  const mustChange = !!data?.user.must_change_password
  React.useEffect(() => { if (mustChange) openSettings("account") }, [mustChange])
  if (error && !data && (error as { status?: number }).status !== 401 && !isSigningOut()) {
    return <div className="mx-auto max-w-[970px] px-6"><ErrorPage error={error} /></div>
  }
  const session = data ? sessionFor(data, true, true) : sessionFor(PENDING_ME, true, false)
  return <Context.Provider value={session}>{children}</Context.Provider>
}

export function SessionGate({ children }: { children: React.ReactNode }) {
  if (!isLiveAuth) return <Context.Provider value={sessionFor(DEMO_ME, false, true)}>{children}</Context.Provider>
  return <LiveSession>{children}</LiveSession>
}

export function QueryProvider({ children }: { children: React.ReactNode }) {
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
}
