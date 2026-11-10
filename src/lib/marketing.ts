import { lang } from "@/i18n"

export function marketingUrl(path: "/get-started" | "/signin" | "/legal/terms-conditions" | "/legal/privacy-policy") {
  return `https://stevinhq.com${lang === "zh" ? "/zh" : ""}${path}`
}
