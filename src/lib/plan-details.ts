// Presentation metadata for workspace subscription tiers. Backend `/api/billing/plans`
// currently returns `name`, `credits_h`, `state`, and `action`; optional `price_h`,
// `tagline`, and `features` fields are honored automatically when core provides them.

export type PlanTier = {
  name: string
  credits_h: string
  price_h?: string | null
  tagline?: string | null
  features?: string[] | null
  state: "current" | "upgrade" | "downgrade" | "other"
  action: "" | "checkout" | "portal"
}

export type PlanPresentation = {
  key: string
  isFree: boolean
  tagline: string
  priceLabel: string | null
  leadIn: string
  features: string[]
}

type TierDefaults = {
  tagline: string
  leadIn: string
  features: string[]
}

const TIER_DEFAULTS: Record<string, TierDefaults> = {
  free: {
    tagline: "用真实工作试用助手",
    leadIn: "包含：",
    features: [
      "完整助手，全部插件",
      "后台任务与例行程序",
      "团队记忆",
      "Slack、飞书与 MCP 集成",
    ],
  },
  starter: {
    tagline: "适合小团队日常协作",
    leadIn: "包含 Free 全部功能，并增加：",
    features: [
      "更高的月度额度",
      "后台任务与自动化流程",
      "团队权限管理",
    ],
  },
  pro: {
    tagline: "适合认真干活的团队",
    leadIn: "包含 Free 全部功能，并增加：",
    features: [
      "更高的月度额度",
      "更多并发后台任务与自动化",
      "团队权限与审计管理",
      "优先支持",
    ],
  },
  max: {
    tagline: "适合重度依赖它的团队",
    leadIn: "包含 Pro 全部功能，并增加：",
    features: [
      "大幅提升的月度额度",
      "高频自动化与长任务支持",
      "多渠道深度协作",
      "优先响应与专属支持",
    ],
  },
  team: {
    tagline: "适合规模化协作的团队",
    leadIn: "包含 Pro 全部功能，并增加：",
    features: [
      "团队共享更高月度额度",
      "精细化权限与审计管理",
      "优先支持",
    ],
  },
  business: {
    tagline: "适合多部门协同的组织",
    leadIn: "包含更高额度与组织级管理：",
    features: [
      "组织级高月度额度",
      "精细化权限与审计管理",
      "优先响应与专属支持",
    ],
  },
  enterprise: {
    tagline: "适合大型组织的定制方案",
    leadIn: "包含定制化能力与支持：",
    features: [
      "按需定制月度额度",
      "专属部署与安全合规支持",
      "优先响应与专属支持",
    ],
  },
}

export function describePlan(
  plan: PlanTier,
  translate: (text: string) => string = (s) => s
): PlanPresentation {
  const key = plan.name.trim().toLowerCase()
  const isFree = key === "free"
  const defaults = TIER_DEFAULTS[key]
  const rawPrice = plan.price_h?.trim()
  const priceLabel = rawPrice ? rawPrice : isFree ? translate("免费") : null
  const rawTagline = plan.tagline?.trim()
  const tagline = rawTagline || (defaults ? translate(defaults.tagline) : "")
  const backendFeatures = Array.isArray(plan.features)
    ? plan.features.map((item) => item.trim()).filter(Boolean)
    : []
  const features = backendFeatures.length > 0
    ? backendFeatures
    : (defaults ? defaults.features.map(translate) : [])
  const leadIn = backendFeatures.length > 0
    ? translate("包含：")
    : (defaults ? translate(defaults.leadIn) : "")

  return {
    key,
    isFree,
    tagline,
    priceLabel,
    leadIn,
    features,
  }
}
