// 自定义 (Customize) holds three lists, as Claude's Customize page does: 插件 (Plugins), 技能 and MCP. One
// sidebar entry opens it; on each list the first row starts with these three as plain buttons
// (the current one on a grey ground), a short line, then the list's own 已添加 / 可添加.
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { pathOf } from "@/lib/router"
import { tr } from "@/i18n"

export const CUSTOMIZE = [
  { id: "integrations", label: tr("插件") },
  { id: "skills", label: tr("技能") },
  { id: "mcps", label: tr("MCP|列表") },
] as const
export const CUSTOMIZE_IDS: string[] = CUSTOMIZE.map((c) => c.id)

export function CustomizeNav({ current }: { current: (typeof CUSTOMIZE)[number]["id"] }) {
  return (
    <nav aria-label={tr("自定义|页面")} className="flex items-center gap-0.5">
      {CUSTOMIZE.map((c) => (
        <Button key={c.id} variant="ghost" asChild aria-current={c.id === current ? "page" : undefined}
          className={cn("px-3 font-normal", c.id === current ? "bg-muted text-foreground hover:bg-muted" : "text-text-secondary")}>
          <a href={pathOf(c.id)}>{c.label}</a>
        </Button>
      ))}
    </nav>
  )
}
