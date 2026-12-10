import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query"
import * as React from "react"

import { Skeleton, SkeletonGroup } from "@/components/ui/skeleton"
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

function AppShellSkeleton() {
  return (
    <SkeletonGroup aria-label={tr("加载中")} className="flex h-svh w-full overflow-hidden bg-background">
      <div className="hidden w-60 shrink-0 flex-col gap-5 border-r border-sidebar-border bg-sidebar p-3 md:flex">
        <div className="flex items-center gap-2 px-2 py-1.5">
          <Skeleton className="size-5 rounded-md" />
          <Skeleton className="h-4 w-20" />
        </div>
        <div className="flex flex-col gap-1">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="flex h-8 items-center gap-2.5 px-2.5">
              <Skeleton className="size-4 shrink-0 rounded-md" />
              <Skeleton className={i % 2 === 0 ? "h-3.5 w-20" : "h-3.5 w-24"} />
            </div>
          ))}
        </div>
        <div className="mt-2 flex flex-col gap-1">
          <Skeleton className="mx-2.5 mb-1 h-3 w-16" />
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="flex h-8 items-center px-2.5">
              <Skeleton className={i === 0 ? "h-3.5 w-36" : i === 1 ? "h-3.5 w-28" : i === 2 ? "h-3.5 w-40" : "h-3.5 w-32"} />
            </div>
          ))}
        </div>
        <div className="mt-auto flex items-center gap-2.5 px-2 py-1.5">
          <Skeleton className="size-7 shrink-0 rounded-full" />
          <div className="flex flex-col gap-1.5">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-2.5 w-28" />
          </div>
        </div>
      </div>
      <div className="flex flex-1 flex-col items-center px-6 pt-16 sm:pt-24">
        <div className="w-full max-w-[640px]">
          <Skeleton className="mb-3.5 ml-1 h-5 w-24" />
          <Skeleton className="h-[116px] w-full rounded-2xl" />
        </div>
      </div>
    </SkeletonGroup>
  )
}

// Nothing of the console draws until core says who you are. No session: core's 401 sends you
// to /login?next=<here> (lib/api.ts), the same place its own pages would.
function LiveSession({ children }: { children: React.ReactNode }) {
  const { data, error } = useQuery({ queryKey: ["me"], queryFn: () => api<Me>("/api/me"), staleTime: 60_000 })
  // A seeded password must be changed before anything else (core's own pages force /account).
  const mustChange = !!data?.user.must_change_password
  React.useEffect(() => { if (mustChange) openSettings("account") }, [mustChange])
  if (error && (error as { status?: number }).status !== 401) return <div className="mx-auto max-w-[970px] px-6"><ErrorPage error={error} /></div>
  if (!data) return <AppShellSkeleton />
  return <Context.Provider value={sessionFor(data, true)}>{children}</Context.Provider>
}

export function SessionGate({ children }: { children: React.ReactNode }) {
  if (!isLiveAuth) return <Context.Provider value={sessionFor(DEMO_ME, false)}>{children}</Context.Provider>
  return <LiveSession>{children}</LiveSession>
}

export function QueryProvider({ children }: { children: React.ReactNode }) {
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
}
