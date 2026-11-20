// A call in progress, in one capsule: mute, a sign the line is open, the clock, and end. The
// same capsule stands alone under the voice view and sits inside the record's message field.
import type { Ref } from "react"
import { AudioLines, Mic, MicOff, PhoneOff } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Kbd } from "@/components/ui/kbd"
import { Toggle } from "@/components/ui/toggle"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { tr } from "@/i18n"
import { cn } from "@/lib/utils"

export function CallControls({ muted, onMuted, clock, clockLabel, onEnd, ending, dense, muteRef, className }: {
  muted: boolean
  onMuted: (muted: boolean) => void
  clock: string
  clockLabel?: string
  onEnd: () => void
  ending?: boolean
  // Inside a field the buttons are a field's size; a thumb still gets 44px either way.
  dense?: boolean
  muteRef?: Ref<HTMLButtonElement>
  className?: string
}) {
  // Under the voice view the caption sits just above the capsule; a hint must not cover it.
  const side = dense ? "top" : "bottom"
  const size = cn(dense ? "size-7" : "size-9", "max-sm:size-11")
  return (
    <div role="group" aria-label={tr("通话")} className={cn("flex w-fit shrink-0 items-center gap-2 rounded-full bg-muted p-0.5", className)}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Toggle
            ref={muteRef}
            pressed={muted}
            onPressedChange={onMuted}
            aria-label={muted ? tr("取消静音") : tr("静音")}
            className={cn("min-w-0 rounded-full p-0 text-foreground hover:bg-background aria-pressed:bg-foreground aria-pressed:text-background aria-pressed:hover:bg-foreground/90 aria-pressed:hover:text-background data-[state=on]:bg-foreground", size)}
          >
            {muted ? <MicOff /> : <Mic />}
          </Toggle>
        </TooltipTrigger>
        <TooltipContent side={side} className="flex items-center gap-2">{muted ? tr("取消静音") : tr("静音")} <Kbd>M</Kbd></TooltipContent>
      </Tooltip>
      <AudioLines aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      <span role="timer" aria-label={clockLabel} className="min-w-9 text-center text-sm text-muted-foreground tabular-nums">{clock}</span>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="destructive"
            size="icon"
            className={cn("rounded-full bg-destructive text-white hover:bg-destructive/90 dark:bg-destructive dark:hover:bg-destructive/90", size)}
            aria-label={tr("结束")}
            disabled={ending}
            onClick={onEnd}
          >
            <PhoneOff />
          </Button>
        </TooltipTrigger>
        <TooltipContent side={side}>{tr("结束对话")}</TooltipContent>
      </Tooltip>
    </div>
  )
}
