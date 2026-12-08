import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query"
import * as React from "react"

import { openSettings } from "@/lib/settings-route"
import { api, type Me } from "@/lib/api"
import { ErrorPage } from "@/pages/status"
import { isLiveAuth } from "@/lib/auth-api"
import { tr } from "@/i18n"

export const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: (count, error) => count < 2 && !(error as { status?: number }).status, refetchOnWindowFocus: false, gcTime: 30 * 60_000 } },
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

type Session = { me: Me; live: boolean; can: (permission: string) => boolean; visible: (page: string) => boolean }
const Context = React.createContext<Session | null>(null)

export function useSession(): Session {
  return React.useContext(Context)!
}

function sessionFor(me: Me, live: boolean): Session {
  const pages = new Set(me.nav.flatMap((group) => group.items.map((item) => item.id)))
  return {
    me,
    live,
    // An unscoped permission answers all or none; a scoped one is usable at own or wider.
    can: (permission) => !live || (me.scopes[permission] ?? "none") !== "none",
    visible: (page) => !live || pages.has(page) || ((page === "sessions" || page === "new") && (me.scopes["sessions:read"] ?? "none") !== "none"),
  }
}

// Nothing of the console draws until core says who you are. No session: core's 401 sends you
// to /login?next=<here> (lib/api.ts), the same place its own pages would.
function LiveSession({ children }: { children: React.ReactNode }) {
  const { data, error } = useQuery({ queryKey: ["me"], queryFn: () => api<Me>("/api/me"), staleTime: 60_000 })
  // A seeded password must be changed before anything else (core's own pages force /account).
  const mustChange = !!data?.user.must_change_password
  React.useEffect(() => { if (mustChange) openSettings("account") }, [mustChange])
  if (error && (error as { status?: number }).status !== 401) return <div className="mx-auto max-w-[970px] px-6"><ErrorPage error={error} /></div>
  if (!data) return <div aria-busy="true" className="h-svh" />
  return <Context.Provider value={sessionFor(data, true)}>{children}</Context.Provider>
}

export function SessionGate({ children }: { children: React.ReactNode }) {
  if (!isLiveAuth) return <Context.Provider value={sessionFor(DEMO_ME, false)}>{children}</Context.Provider>
  return <LiveSession>{children}</LiveSession>
}

export function QueryProvider({ children }: { children: React.ReactNode }) {
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
}
