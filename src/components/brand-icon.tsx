import type { SimpleIcon } from "simple-icons"
import { siFigma, siGithub, siGoogledrive, siLinear, siNotion, siPostgresql, siSentry, siTelegram, siWhatsapp } from "simple-icons"

export const BRAND_ICONS: Record<string, SimpleIcon> = {
  figma: siFigma,
  gdrive: siGoogledrive,
  github: siGithub,
  linear: siLinear,
  notion: siNotion,
  postgres: siPostgresql,
  sentry: siSentry,
  telegram: siTelegram,
  whatsapp: siWhatsapp,
}

export function BrandIcon({ icon, className }: { icon: SimpleIcon; className?: string }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 24 24" fill="currentColor" focusable="false">
      <path d={icon.path} />
    </svg>
  )
}
