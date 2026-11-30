// Core's billing reads (console/api.py): GET /api/billing/usage (plan, current period, used,
// day buckets, per model) and GET /api/billing/plans (each tier relative to the current one).
// Changing plan leaves for Stripe: POST /api/billing/checkout {tier} from free, or
// POST /api/billing/portal {tier?} for every change to a paid plan; both answer {url}.
import { useQuery } from "@tanstack/react-query"

import { api } from "@/lib/api"
import { checkoutSessionId } from "@/lib/billing-return"
import { useSession } from "@/session"
import { tr } from "@/i18n"

export const BILLING_USAGE_KEY = ["billing", "usage"] as const
export const BILLING_PLANS_KEY = ["billing", "plans"] as const

export type Usage = {
  plan_name: string
  pricing_pending: number
  included_tokens: number
  period_start: string
  period_end: string
  used_tokens: number
  included_credits: number
  used_credits: number
  percent: number
  daily: { date: string; tokens: number; credits: number }[]
  by_model: { model: string; credits: number; share: number }[]
}
export type Plans = {
  plan_name: string
  billing_enabled: boolean
  manageable: boolean
  scheduled_plan?: string | null
  scheduled_effective_at?: string | null
  plans: { name: string; credits_h: string; state: "current" | "upgrade" | "downgrade" | "other"; action: "" | "checkout" | "portal" }[]
}

// The current period's usage, shared by the settings dialog and the user menu's bar.
export function useUsage() {
  const { live, can } = useSession()
  return useQuery({
    queryKey: BILLING_USAGE_KEY,
    queryFn: () => {
      const sessionId = checkoutSessionId(window.location.pathname, window.location.search)
      return api<Usage>(sessionId ? `/api/billing/usage?session_id=${encodeURIComponent(sessionId)}` : "/api/billing/usage")
    },
    enabled: live && can("usage:read"),
    staleTime: 60_000,
    refetchInterval: 60_000,
  })
}

// A plan's name as the console shows it, the same in the sidebar, the account menu and the plan
// cards. Core sends the plan's key (free, pro, max); one without a word here is capitalised.
const PLAN_LABEL: Record<string, string> = { free: tr("免费"), starter: "Starter", pro: "Pro", team: "Team", business: "Business", enterprise: "Enterprise" }
export const planLabel = (name: string) => PLAN_LABEL[name.toLowerCase()] ?? name.charAt(0).toUpperCase() + name.slice(1)
