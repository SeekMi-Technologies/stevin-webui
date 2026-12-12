// Lightweight presentation metadata for workspace subscription tiers.
// Official list prices match https://stevinhq.com/pricing; backend `price_h`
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
  priceAmount: string | null
  pricePeriod: string | null
  priceLabel: string | null
}

const TIER_PRICE: Record<string, string> = {
  free: "$0",
  pro: "$20",
  max: "$100",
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
  const defaultAmount = TIER_PRICE[key] ?? null
  const priceAmount = rawPrice ? null : defaultAmount
  const pricePeriod = rawPrice ? null : defaultAmount ? translate("/ 月") : null
  const priceLabel = rawPrice || (defaultAmount ? `${defaultAmount} ${translate("/ 月")}` : null)
  const rawTagline = plan.tagline?.trim()
  const fallback = TIER_TAGLINE[key]
  const tagline = rawTagline || (fallback ? translate(fallback) : "")

  return {
    key,
    isFree,
    tagline,
    priceAmount,
    pricePeriod,
    priceLabel,
  }
}
