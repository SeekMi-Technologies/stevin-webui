import { tr } from "@/i18n"
import type { Me } from "@/lib/api"

// The demo build's "you": the same shape /api/me returns, everything visible.
export const ME: Me = {
  user: { id: "siyuan.chen@seekmi.ai", role: "owner", email: "siyuan@kuei.ai", name: tr("陈思远"), must_change_password: false, timezone: null },
  auth_enabled: false,
  scopes: { "skills:write": "all" },
  features: { live: true },
  nav: [],
  plan_name: "Pro",
  org_name: "Kuei",
  org_timezone: null,
  default_timezone: "America/Los_Angeles",
  lang: "zh",
  build: "demo",
}
