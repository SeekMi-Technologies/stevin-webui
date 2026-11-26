import * as React from "react"
import { CircleHelp } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"

type HelpTipProps = {
  label: string
  size?: React.ComponentProps<typeof Button>["size"]
  side?: React.ComponentProps<typeof TooltipContent>["side"]
  align?: React.ComponentProps<typeof TooltipContent>["align"]
  collisionPadding?: React.ComponentProps<typeof TooltipContent>["collisionPadding"]
  className?: string
  contentClassName?: string
  children: React.ReactNode
}

export function HelpTip({
  label,
  size = "icon",
  side,
  align,
  collisionPadding,
  className,
  contentClassName,
  children,
}: HelpTipProps) {
  const id = React.useId()
  const triggerRef = React.useRef<HTMLButtonElement>(null)
  const [portalContainer, setPortalContainer] = React.useState<HTMLElement | null>(null)
  const [hovered, setHovered] = React.useState(false)
  const [focused, setFocused] = React.useState(false)
  const [pinned, setPinned] = React.useState(false)
  const [dismissed, setDismissed] = React.useState(false)
  const open = !dismissed && (hovered || focused || pinned)

  React.useEffect(() => {
    if (!open) return
    const close = () => {
      setPinned(false)
      setDismissed(true)
    }
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target
      if (!(target instanceof Node)) return
      const content = Array.from(document.querySelectorAll<HTMLElement>("[data-help-tip-content]"))
        .find((element) => element.dataset.helpTipContent === id)
      if (triggerRef.current?.contains(target) || content?.contains(target)) return
      close()
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") close()
    }
    document.addEventListener("pointerdown", onPointerDown, true)
    document.addEventListener("keydown", onKeyDown, true)
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true)
      document.removeEventListener("keydown", onKeyDown, true)
    }
  }, [id, open])

  return (
    <TooltipProvider delayDuration={0}>
      <Tooltip open={open}>
        <TooltipTrigger asChild>
          <Button
            ref={triggerRef}
            type="button"
            variant="ghost"
            size={size}
            aria-label={label}
            data-help-tip-trigger={id}
            className={cn(size === "icon-xs" && "shrink-0 text-muted-foreground", className)}
            onPointerEnter={() => {
              setPortalContainer(triggerRef.current?.closest<HTMLElement>('[role="dialog"], main') ?? null)
              setHovered(true)
            }}
            onPointerLeave={() => {
              setHovered(false)
              if (!focused) setDismissed(false)
            }}
            onFocus={() => {
              setPortalContainer(triggerRef.current?.closest<HTMLElement>('[role="dialog"], main') ?? null)
              setFocused(true)
              setDismissed(false)
            }}
            onBlur={() => {
              setFocused(false)
              setDismissed(false)
            }}
            onClick={(event) => {
              event.preventDefault()
              const next = !pinned
              setPinned(next)
              setDismissed(!next)
            }}
          >
            <CircleHelp aria-hidden="true" className={size === "icon-xs" ? "size-3.5" : undefined} />
          </Button>
        </TooltipTrigger>
        <TooltipContent
          side={side}
          align={align}
          collisionPadding={collisionPadding}
          portalContainer={portalContainer}
          data-help-tip-content={id}
          className={contentClassName}
        >
          {children}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
