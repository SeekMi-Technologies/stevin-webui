import * as React from "react"
import { ChevronDown, ChevronUp, Globe, MessageSquare, Mic, Phone, Search, X } from "lucide-react"
import { BRAND_ICONS, BrandIcon } from "@/components/brand-icon"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import feishuLogo from "@/assets/providers/feishu.png"
import slackLogo from "@/assets/providers/slack.png"
import { tr } from "@/i18n"
import { sessionChannelLabel, type SessionChannel } from "@/lib/sessions"
import { cn } from "@/lib/utils"

export function SessionChannelIcon({
  channel,
  className,
  monochrome = false,
}: {
  channel: SessionChannel
  className?: string
  monochrome?: boolean
}) {
  const label = sessionChannelLabel(channel)
  const logo = channel === "slack" ? slackLogo : feishuLogo

  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex size-3.5 shrink-0 items-center justify-center [&>img]:size-full [&>img]:object-contain [&>svg]:size-full",
        monochrome && "text-muted-foreground",
        className
      )}
    >
      {channel === "slack" || channel === "feishu" ? (
        monochrome ? (
          <span
            className="size-full bg-current"
            style={{
              maskImage: `url(${logo})`,
              WebkitMaskImage: `url(${logo})`,
              maskSize: "contain",
              WebkitMaskSize: "contain",
              maskRepeat: "no-repeat",
              WebkitMaskRepeat: "no-repeat",
              maskPosition: "center",
              WebkitMaskPosition: "center",
            }}
          />
        ) : (
          <img src={logo} alt="" />
        )
      ) : channel === "whatsapp" ? (
        monochrome ? (
          <BrandIcon icon={BRAND_ICONS.whatsapp} />
        ) : (
          <BrandIcon icon={BRAND_ICONS.whatsapp} className="text-[#25D366]" />
        )
      ) : channel === "web" ? (
        <Globe className="text-muted-foreground" />
      ) : channel === "voice" ? (
        <Mic className="text-muted-foreground" />
      ) : channel === "phone" ? (
        <Phone className="text-muted-foreground" />
      ) : (
        <MessageSquare className="text-muted-foreground" />
      )}
    </span>
  )
}

export function isAppChannel(channel: SessionChannel): boolean {
  return channel === "slack" || channel === "feishu" || channel === "whatsapp"
}

function RenameSessionForm({
  initialTitle,
  onCancel,
  onSave,
}: {
  initialTitle: string
  onCancel: () => void
  onSave: (title: string) => void
}) {
  const [value, setValue] = React.useState(initialTitle)

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!value.trim()) return
    onSave(value.trim())
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>{tr("重命名对话")}</DialogTitle>
        <DialogDescription>
          {tr("输入新的对话标题，便于在侧边栏中快速定位。")}
        </DialogDescription>
      </DialogHeader>
      <Input
        autoFocus
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={tr("输入对话标题")}
      />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          {tr("取消")}
        </Button>
        <Button type="submit" disabled={!value.trim()}>
          {tr("保存")}
        </Button>
      </DialogFooter>
    </form>
  )
}

export function RenameSessionDialog({
  open,
  onOpenChange,
  initialTitle,
  onSave,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  initialTitle: string
  onSave: (title: string) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {open && (
          <RenameSessionForm
            key={initialTitle}
            initialTitle={initialTitle}
            onCancel={() => onOpenChange(false)}
            onSave={(title) => {
              onSave(title)
              onOpenChange(false)
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

export function UserMessageFold({
  text,
  forceExpanded = false,
  children,
}: {
  text: string
  forceExpanded?: boolean
  children: React.ReactNode
}) {
  const [open, setOpen] = React.useState(false)
  const [overflows, setOverflows] = React.useState(false)
  const clipRef = React.useRef<HTMLDivElement>(null)
  const expanded = open || forceExpanded
  // Written by core for the model (a task run, a voice turn), not typed by a person: two lines
  // and a label are enough until someone asks for the rest.
  const system = /^(\[Background task execution\]|##\s*Voice conversation context)/i.test(text.trim())

  React.useLayoutEffect(() => {
    const el = clipRef.current
    if (!el || expanded) return
    const measure = () => setOverflows(el.scrollHeight > el.clientHeight + 2)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [text, expanded])

  const folded = overflows && !expanded

  return (
    <div className="min-w-0">
      {system && <div className="mb-1 text-xs font-medium text-muted-foreground select-none">{tr("系统指令")}</div>}
      <div
        ref={clipRef}
        className={cn(
          system && "text-muted-foreground",
          !expanded && (system ? "max-h-[4.5rem] overflow-hidden" : "max-h-44 overflow-hidden"),
          folded &&
            "[mask-image:linear-gradient(to_bottom,black_calc(100%-2rem),transparent)]"
        )}
      >
        {children}
      </div>
      {overflows && (
        <div className="-mr-1.5 -mb-1 mt-1 flex justify-end select-none">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-expanded={expanded}
            onClick={() => setOpen((v) => !v)}
            className="h-6 px-2 text-xs text-muted-foreground hover:text-foreground"
          >
            {expanded ? tr("收起") : tr("展开全部")}
          </Button>
        </div>
      )}
    </div>
  )
}

export type SessionRailItem = {
  id: number
  prompt: string
  reply?: string
}

export function SessionMessageRail({
  items,
  activeId,
  onSelect,
}: {
  items: SessionRailItem[]
  activeId: number | null
  onSelect: (id: number) => void
}) {
  const [hovered, setHovered] = React.useState<{
    item: SessionRailItem
    top: number
  } | null>(null)
  const closeTimer = React.useRef<number | null>(null)

  React.useEffect(() => {
    return () => {
      if (closeTimer.current) window.clearTimeout(closeTimer.current)
    }
  }, [])

  if (items.length < 2) return null

  const showPreview = (item: SessionRailItem, target: HTMLElement) => {
    if (closeTimer.current) {
      window.clearTimeout(closeTimer.current)
      closeTimer.current = null
    }
    setHovered({
      item,
      top: target.offsetTop + target.offsetHeight / 2,
    })
  }

  const scheduleHide = () => {
    if (closeTimer.current) window.clearTimeout(closeTimer.current)
    closeTimer.current = window.setTimeout(() => setHovered(null), 120)
  }

  return (
    <div
      role="toolbar"
      aria-label={tr("消息导航")}
      aria-orientation="vertical"
      onMouseLeave={scheduleHide}
      className="group/rail absolute top-1/2 right-2.5 z-10 hidden w-6 -translate-y-1/2 flex-col sm:flex"
    >
      {items.map((item, idx) => {
        const lit = item.id === (hovered?.item.id ?? activeId)
        return (
          <button
            key={item.id}
            type="button"
            aria-label={`${idx + 1}/${items.length}: ${item.prompt.slice(0, 60)}`}
            aria-current={item.id === activeId ? "true" : undefined}
            onMouseEnter={(e) => showPreview(item, e.currentTarget)}
            onFocus={(e) => showPreview(item, e.currentTarget)}
            onBlur={scheduleHide}
            onClick={() => onSelect(item.id)}
            className="flex w-full shrink-0 cursor-pointer items-center justify-end rounded-sm py-[5px] pr-0.5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <span
              aria-hidden="true"
              className={cn(
                "h-[2px] rounded-full transition-[width,background-color] duration-150 ease-out",
                lit
                  ? "w-3 bg-foreground/45 group-hover/rail:w-5 group-hover/rail:bg-foreground group-focus-within/rail:w-5 group-focus-within/rail:bg-foreground"
                  : "w-2 bg-foreground/20 group-hover/rail:w-3.5 group-hover/rail:bg-foreground/45 group-focus-within/rail:w-3.5 group-focus-within/rail:bg-foreground/45"
              )}
            />
          </button>
        )
      })}

      {hovered && (
        <div
          onMouseEnter={() => {
            if (closeTimer.current) {
              window.clearTimeout(closeTimer.current)
              closeTimer.current = null
            }
          }}
          onMouseLeave={scheduleHide}
          style={{ top: hovered.top }}
          className="pointer-events-auto absolute right-8 w-72 -translate-y-1/2 rounded-xl border border-border bg-popover p-3 text-popover-foreground shadow-lg"
        >
          <div className="flex flex-col gap-1">
            <p className="line-clamp-2 text-xs leading-snug font-medium text-foreground">
              {hovered.item.prompt}
            </p>
            {hovered.item.reply && (
              <p className="line-clamp-3 text-xs leading-snug text-muted-foreground">
                {hovered.item.reply}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export function SessionFindBar({
  query,
  onQueryChange,
  matchCount,
  activeIndex,
  onStep,
  onClose,
}: {
  query: string
  onQueryChange: (next: string) => void
  matchCount: number
  activeIndex: number
  onStep: (delta: -1 | 1) => void
  onClose: () => void
}) {
  const inputRef = React.useRef<HTMLInputElement>(null)

  React.useEffect(() => {
    inputRef.current?.focus()
    inputRef.current?.select()
  }, [])

  const trimmed = query.trim()
  const status = !trimmed
    ? ""
    : matchCount === 0
      ? tr("无匹配")
      : `${activeIndex + 1}/${matchCount}`

  return (
    <div
      role="search"
      className="absolute top-3 right-4 z-20 flex w-80 max-w-[calc(100%-2rem)] items-center gap-1 rounded-xl border border-border bg-popover/95 px-2.5 py-1.5 text-popover-foreground shadow-md backdrop-blur-sm"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault()
          onClose()
        } else if (
          e.key === "Enter" &&
          e.target === inputRef.current &&
          !e.nativeEvent.isComposing
        ) {
          e.preventDefault()
          if (matchCount > 0) onStep(e.shiftKey ? -1 : 1)
        }
      }}
    >
      <Search className="size-3.5 shrink-0 text-muted-foreground" />
      <input
        ref={inputRef}
        type="text"
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
        placeholder={tr("在当前对话中查找…")}
        aria-label={tr("在当前对话中查找…")}
        className="min-w-0 flex-1 bg-transparent text-sm text-popover-foreground outline-none placeholder:text-muted-foreground"
      />
      {status && (
        <span
          aria-live="polite"
          className="shrink-0 px-1 text-xs text-muted-foreground tabular-nums"
        >
          {status}
        </span>
      )}
      <div className="mx-0.5 h-4 w-px bg-border" />
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        disabled={matchCount === 0}
        onClick={() => onStep(-1)}
        aria-label={tr("上一个匹配")}
        title={tr("上一个匹配")}
        className="size-6 shrink-0 text-muted-foreground hover:text-foreground"
      >
        <ChevronUp className="size-3.5" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        disabled={matchCount === 0}
        onClick={() => onStep(1)}
        aria-label={tr("下一个匹配")}
        title={tr("下一个匹配")}
        className="size-6 shrink-0 text-muted-foreground hover:text-foreground"
      >
        <ChevronDown className="size-3.5" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={onClose}
        aria-label={tr("关闭查找")}
        title={tr("关闭查找")}
        className="size-6 shrink-0 text-muted-foreground hover:text-foreground"
      >
        <X className="size-3.5" />
      </Button>
    </div>
  )
}
