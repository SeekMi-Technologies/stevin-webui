import * as React from "react"
import { ChevronDown, Lightbulb, Plug, Plus } from "lucide-react"

import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { navigate } from "@/lib/router"
import { tr } from "@/i18n"

export function CustomizeAdd({ canAddMcp = true, canAddSkill = true, onAddMcp }: {
  canAddMcp?: boolean
  canAddSkill?: boolean
  onAddMcp: () => void
}) {
  const [portalContainer] = React.useState<HTMLElement | null>(() => document.querySelector("main"))
  if (!canAddMcp && !canAddSkill) return null

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button aria-label={tr("添加")} className="group/add aria-expanded:bg-primary aria-expanded:text-primary-foreground">
          <Plus data-icon="inline-start" className="max-sm:m-0" />
          <span className="max-sm:hidden">{tr("添加|自定义")}</span>
          <ChevronDown data-icon="inline-end" className="transition-transform group-aria-expanded/add:rotate-180 max-sm:hidden" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" portalContainer={portalContainer}>
        {canAddMcp && <DropdownMenuItem onSelect={onAddMcp}>
          <Plug />{tr("添加 MCP")}
        </DropdownMenuItem>}
        {canAddSkill && <DropdownMenuItem onSelect={() => navigate("skills/new", { search: location.search })}>
          <Lightbulb />{tr("新建技能")}
        </DropdownMenuItem>}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
