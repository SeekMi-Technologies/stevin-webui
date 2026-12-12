// Lightweight presentation metadata for workspace subscription tiers.
// Tiers currently differ mainly by monthly credit quota; backend `price_h`
// and `tagline` fields are honored automatically when core provides them.

export type PlanTier = {
  name: string
  credits_h: string
  price_h?: string | null
  tagline?: string | null
  state: "current" | "upgrade" | "downgrade" | "other"
  action: "" | "checkout" | "portal"
}

export type PlanPresentation = {
  key: string
  isFree: boolean
  tagline: string
  priceLabel: string | null
}

const TIER_TAGLINE: Record<string, string> = {
  free: "用真实工作试用助手",
  starter: "适合小团队日常协作",
  pro: "适合认真干活的团队",
  max: "适合重度依赖它的团队",
  team: "适合规模化协作的团队",
  business: "适合多部门协同的组织",
  enterprise: "适合大型组织的定制方案",
}

export function describePlan(
  plan: PlanTier,
  translate: (text: string) => string = (s) => s
): PlanPresentation {
  const key = plan.name.trim().toLowerCase()
  const isFree = key === "free"
  const rawPrice = plan.price_h?.trim()
  const priceLabel = rawPrice ? rawPrice : isFree ? translate("免费") : null
  const rawTagline = plan.tagline?.trim()
  const fallback = TIER_TAGLINE[key]
  const tagline = rawTagline || (fallback ? translate(fallback) : "")

  return {
    key,
    isFree,
    tagline,
    priceLabel,
  }
}
