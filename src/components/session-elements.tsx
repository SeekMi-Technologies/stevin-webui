import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  ArrowUpRight,
  Blocks,
  BookOpen,
  Brain,
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  Download,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Globe,
  LoaderCircle,
  Lock,
  MessageSquare,
  Mic,
  Paperclip,
  Pencil,
  Phone,
  Plug,
  Plus,
  Search,
  X,
} from "lucide-react"

import { BRAND_ICONS, BrandIcon } from "@/components/brand-icon"
import { Markdown } from "@/components/markdown"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceLine,
  TraceTitle,
} from "@/components/ui/trace"
import { When } from "@/components/when"
import feishuLogo from "@/assets/providers/feishu.png"
import slackLogo from "@/assets/providers/slack.png"
import { STATUS_LABEL } from "@/data"
import { lang, tr } from "@/i18n"
import { MODEL_ENDPOINT, type Account, type ModelCard } from "@/lib/account"
import { api, errorText } from "@/lib/api"
import { navigate, pathOf } from "@/lib/router"
import { toTask, type CoreTaskDetail } from "@/lib/tasks"
import {
  buildSessionInspector,
  sessionChannelLabel,
  sessionKindLabel,
  type SessionArtifact,
  type SessionChannel,
  type SessionKind,
  type SessionMessage,
  type SessionReasoning,
  type SessionSource,
  type SessionSteps,
  type SessionSuggestion,
} from "@/lib/sessions"
import { dayTime, stamp, when } from "@/lib/time"
import { toast } from "@/lib/toast"
import { cn } from "@/lib/utils"

type ActionIconProps = {
  className?: string
  strokeWidth?: number
}

function ActionCopyIcon({ className, strokeWidth = 1.55 }: ActionIconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <rect x="3" y="3" width="9.5" height="9.5" rx="2" />
      <path d="M12.5 7.5H15a2 2 0 0 1 2 2V15a2 2 0 0 1-2 2H9.5a2 2 0 0 1-2-2v-2.5" />
    </svg>
  )
}

function ActionSpeakIcon({ className, strokeWidth = 1.55 }: ActionIconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M3 8.2a1.4 1.4 0 0 1 1.4-1.4h2.1l3.6-2.9a.85.85 0 0 1 1.4.66v10.88a.85.85 0 0 1-1.4.66L6.5 13.2H4.4A1.4 1.4 0 0 1 3 11.8V8.2Z" />
      <path d="M14.1 7.8a3.2 3.2 0 0 1 0 4.4" />
      <path d="M16.3 5.8a6 6 0 0 1 0 8.4" />
    </svg>
  )
}

function ActionThumbUpIcon({ className, strokeWidth = 1.55 }: ActionIconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M5.2 9.2H4.4A1.4 1.4 0 0 0 3 10.6v3.7a1.6 1.6 0 0 0 1.6 1.6h8.2a2.2 2.2 0 0 0 2.15-1.74l.8-3.6a1.9 1.9 0 0 0-1.85-2.31H11.2l.45-2.3a1.9 1.9 0 0 0-1.56-2.23.95.95 0 0 0-1.02.47L6.7 8.1a2 2 0 0 1-1.5 1.1Z" />
    </svg>
  )
}

function ActionThumbDownIcon({ className, strokeWidth = 1.55 }: ActionIconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M5.2 10.8H4.4A1.4 1.4 0 0 1 3 9.4V5.7a1.6 1.6 0 0 1 1.6-1.6h8.2a2.2 2.2 0 0 1 2.15 1.74l.8 3.6a1.9 1.9 0 0 1-1.85 2.31H11.2l.45 2.3a1.9 1.9 0 0 1-1.56 2.23.95.95 0 0 1-1.02-.47L6.7 11.9a2 2 0 0 0-1.5-1.1Z" />
    </svg>
  )
}

function ActionRefreshIcon({ className, strokeWidth = 1.55 }: ActionIconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M4.2 8.6A6 6 0 0 1 15.2 6.8" />
      <path d="M15.8 3.8v3.2h-3.2" />
      <path d="M15.8 11.4a6 6 0 0 1-11 1.8" />
      <path d="M4.2 16.2V13h3.2" />
    </svg>
  )
}

function copyText(text: string, done: string) {
  void navigator.clipboard?.writeText(text).then(
    () => toast.success(done),
    () => toast.error(tr("复制失败"))
  )
}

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

export function ReasoningTrace({
  reasoning,
  defaultOpen = false,
}: {
  reasoning: SessionReasoning
  defaultOpen?: boolean
}) {
  const [open, setOpen] = React.useState<boolean | undefined>(
    defaultOpen ? true : undefined
  )
  const isOpen = open ?? Boolean(reasoning.streaming)

  const label = reasoning.streaming
    ? tr("正在思考…")
    : tr("思考了 {0} 秒", [reasoning.durationSec])

  if (!reasoning.text?.trim()) {
    return (
      <Trace>
        <TraceLine status={reasoning.streaming ? "running" : undefined}>
          <TraceTitle>{label}</TraceTitle>
        </TraceLine>
      </Trace>
    )
  }

  return (
    <Trace>
      <TraceCollapsible open={isOpen} onOpenChange={setOpen}>
        <TraceCollapsibleTrigger>
          <TraceLine status={reasoning.streaming ? "running" : undefined}>
            <TraceTitle>{label}</TraceTitle>
          </TraceLine>
        </TraceCollapsibleTrigger>
        <TraceCollapsibleContent className="border-l-0 pt-2 pl-0">
          <div className="rounded-xl border border-border/80 bg-background px-4 py-3">
            <ScrollArea className="max-h-80 w-full [&>[data-slot=scroll-area-viewport]]:max-h-80 [&>[data-slot=scroll-area-viewport]>div]:!block">
              <p className="pr-3 text-[13px] leading-relaxed whitespace-pre-wrap text-muted-foreground">
                {reasoning.text}
              </p>
            </ScrollArea>
          </div>
        </TraceCollapsibleContent>
      </TraceCollapsible>
    </Trace>
  )
}

export function StepsTrace({
  steps,
  defaultOpen = false,
}: {
  steps: SessionSteps
  defaultOpen?: boolean
}) {
  const [open, setOpen] = React.useState(defaultOpen || Boolean(steps.running))

  if (!steps.items.length) {
    return (
      <Trace>
        <TraceLine status={steps.running ? "running" : undefined}>
          <TraceTitle>{steps.summary}</TraceTitle>
        </TraceLine>
      </Trace>
    )
  }

  return (
    <Trace>
      <TraceCollapsible open={open} onOpenChange={setOpen}>
        <TraceCollapsibleTrigger>
          <TraceLine status={steps.running ? "running" : undefined}>
            <TraceTitle>{steps.summary}</TraceTitle>
          </TraceLine>
        </TraceCollapsibleTrigger>
        <TraceCollapsibleContent className="border-l-0 pt-2 pl-0">
          <div className="divide-y divide-border/60 overflow-hidden rounded-xl border border-border/80 bg-background">
            {steps.items.map((step, idx) => (
              <div
                key={idx}
                className="flex items-center gap-2.5 px-3.5 py-2.5 text-[13px] transition-colors hover:bg-muted/30"
              >
                {step.status === "running" && (
                  <LoaderCircle className="size-3.5 shrink-0 animate-spin text-muted-foreground" />
                )}
                <span className="shrink-0 text-muted-foreground">
                  {step.label}
                </span>
                {step.detail &&
                  (/^https?:\/\//.test(step.detail) ? (
                    <a
                      href={step.detail}
                      target="_blank"
                      rel="noreferrer"
                      title={step.detail}
                      className="hover:text-info-ink hover:decoration-info-ink min-w-0 flex-1 truncate font-normal text-foreground underline decoration-foreground/40 underline-offset-2 transition-colors"
                    >
                      {step.detail}
                    </a>
                  ) : (
                    <span
                      title={step.detail}
                      className="min-w-0 flex-1 truncate font-normal text-foreground/90"
                    >
                      {step.detail}
                    </span>
                  ))}
                {step.status === "error" && (
                  <span className="shrink-0 text-xs font-medium text-destructive">
                    {tr("失败")}
                  </span>
                )}
                {step.duration && (
                  <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">
                    {step.duration}
                  </span>
                )}
              </div>
            ))}
          </div>
        </TraceCollapsibleContent>
      </TraceCollapsible>
    </Trace>
  )
}

function SourceCitationPill({ source }: { source: SessionSource }) {
  const [open, setOpen] = React.useState(false)
  const closeTimer = React.useRef<number | null>(null)

  const openCard = () => {
    if (closeTimer.current) {
      window.clearTimeout(closeTimer.current)
      closeTimer.current = null
    }
    setOpen(true)
  }

  const scheduleClose = () => {
    closeTimer.current = window.setTimeout(() => setOpen(false), 120)
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <a
          href={source.url}
          target="_blank"
          rel="noreferrer"
          onMouseEnter={openCard}
          onMouseLeave={scheduleClose}
          className={cn(
            "inline-flex items-center gap-0.5 rounded-full border border-border/80 bg-muted/40 px-2 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors",
            "hover:text-info-ink hover:border-info-border hover:bg-info-soft"
          )}
        >
          <span>{source.label}</span>
          <ArrowUpRight className="size-3 opacity-70" />
        </a>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="start"
        sideOffset={6}
        onMouseEnter={openCard}
        onMouseLeave={scheduleClose}
        className="w-72 rounded-2xl p-3.5 shadow-lg"
      >
        <a
          href={source.url}
          target="_blank"
          rel="noreferrer"
          className="flex flex-col gap-2 text-left"
        >
          <div className="text-sm leading-snug font-medium text-foreground">
            {source.title}
          </div>
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Globe className="size-3.5 shrink-0" />
            <span className="truncate">{source.domain}</span>
          </div>
        </a>
      </PopoverContent>
    </Popover>
  )
}

export function SourcesSection({ sources }: { sources: SessionSource[] }) {
  if (!sources.length) return null
  return (
    <div className="flex flex-col gap-2 pt-1">
      <div className="flex flex-wrap items-center gap-1.5">
        {sources.map((src, idx) => (
          <SourceCitationPill key={`${src.url}-${idx}`} source={src} />
        ))}
      </div>
      <div className="flex flex-col gap-1 text-sm">
        <div className="font-medium text-foreground">{tr("参考来源")}:</div>
        <ul className="list-disc space-y-1 pl-5 text-sm">
          {sources.map((src, idx) => (
            <li key={`link-${src.url}-${idx}`}>
              <a
                href={src.url}
                target="_blank"
                rel="noreferrer"
                className="text-info-ink decoration-info-ink/50 hover:decoration-info-ink underline underline-offset-2 transition-colors"
              >
                {src.title}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

export function FollowUpSuggestions({
  suggestions,
  onSelect,
}: {
  suggestions: SessionSuggestion[]
  onSelect: (prompt: string) => void
}) {
  if (!suggestions.length) return null
  return (
    <div className="flex flex-wrap items-center gap-2 pt-1">
      {suggestions.map((item, idx) => (
        <button
          key={`${item.label}-${idx}`}
          type="button"
          onClick={() => onSelect(item.prompt)}
          className="inline-flex items-center gap-2 rounded-lg bg-muted/65 px-3 py-1.5 text-sm font-medium text-foreground transition-colors hover:bg-muted"
        >
          {item.icon === "sheet" ? (
            <FileSpreadsheet className="size-4 shrink-0 text-muted-foreground" />
          ) : (
            <FileText className="size-4 shrink-0 text-muted-foreground" />
          )}
          <span>{item.label}</span>
        </button>
      ))}
    </div>
  )
}

export function LinkifiedText({ text }: { text: string }) {
  const parts = text.split(/(https?:\/\/[^\s]+)/g)
  return (
    <>
      {parts.map((part, idx) => {
        if (!/^https?:\/\//.test(part)) {
          return <React.Fragment key={idx}>{part}</React.Fragment>
        }
        const url = part.replace(
          /[.,;:!?)}\]'".。，；：！？）】」』、—]+$/u,
          ""
        )
        const punctuation = part.slice(url.length)
        return (
          <React.Fragment key={idx}>
            <a
              href={url}
              target="_blank"
              rel="noreferrer"
              className="text-info-ink decoration-info-ink/50 hover:decoration-info-ink underline underline-offset-2 transition-colors"
            >
              {url}
            </a>
            {punctuation}
          </React.Fragment>
        )
      })}
    </>
  )
}

function RelativeTimestamp({
  value,
  className,
}: {
  value: string | null
  className?: string
}) {
  const date = stamp(value)
  if (!date) return null
  const exactFull = date.toLocaleString(lang === "en" ? "en-US" : "zh-CN", {
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
  })

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <time
          dateTime={date.toISOString()}
          className={cn(
            "shrink-0 cursor-default whitespace-nowrap text-xs text-muted-foreground/80 tabular-nums",
            className
          )}
        >
          {when(value)}
        </time>
      </TooltipTrigger>
      <TooltipContent>{exactFull}</TooltipContent>
    </Tooltip>
  )
}

export function ArtifactCard({ artifact }: { artifact: SessionArtifact }) {
  const [open, setOpen] = React.useState(false)

  return (
    <>
      <button
        type="button"
        onClick={() => artifact.preview && setOpen(true)}
        className={cn(
          "group flex w-full max-w-[440px] items-center gap-3 rounded-xl border border-border/70 bg-muted/40 px-3.5 py-3 text-left transition-colors",
          artifact.preview
            ? "cursor-pointer hover:bg-muted/70"
            : "cursor-default"
        )}
      >
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-background text-foreground">
          {artifact.kind === "code" ? (
            <Code2 className="size-4.5" />
          ) : (
            <FileText className="size-4.5" />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-foreground">
            {artifact.title}
          </span>
          <span className="block truncate text-xs text-muted-foreground">
            {artifact.subtitle}
          </span>
        </span>
      </button>

      {artifact.preview && (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent className="flex max-h-[80vh] flex-col sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <FileText className="text-info-ink size-4" />
                <span>{artifact.title}</span>
              </DialogTitle>
              <DialogDescription>{artifact.subtitle}</DialogDescription>
            </DialogHeader>
            <div className="min-h-0 flex-1 overflow-y-auto rounded-lg border bg-muted/20 p-4">
              <Markdown breaks text={artifact.preview} />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  copyText(artifact.preview ?? "", tr("已复制文档内容"))
                }
              >
                <Copy data-icon="inline-start" />
                {tr("复制内容")}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </>
  )
}

export function AssistantActions({
  text,
  created,
  onRegenerate,
  className,
}: {
  text: string
  created: string | null
  onRegenerate?: () => void
  className?: string
}) {
  const [copied, setCopied] = React.useState(false)
  const [speaking, setSpeaking] = React.useState(false)
  const [vote, setVote] = React.useState<"up" | "down" | null>(null)

  React.useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel()
      }
    }
  }, [])

  const handleCopy = () => {
    void copyText(text, tr("已复制消息"))
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1600)
  }

  const handleSpeak = () => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      toast.info(tr("当前浏览器不支持语音朗读"))
      return
    }
    if (speaking) {
      window.speechSynthesis.cancel()
      setSpeaking(false)
      return
    }
    window.speechSynthesis.cancel()
    const plain = text.replace(/[#>*`[\]()_~-]/g, " ").trim()
    const utter = new SpeechSynthesisUtterance(plain)
    utter.lang = lang === "en" ? "en-US" : "zh-CN"
    utter.onend = () => setSpeaking(false)
    utter.onerror = () => setSpeaking(false)
    setSpeaking(true)
    window.speechSynthesis.speak(utter)
  }

  const handleVote = (next: "up" | "down") => {
    setVote((prev) => (prev === next ? null : next))
  }

  return (
    <div className={cn("flex h-7 items-center gap-0 text-muted-foreground", className)}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={tr("复制消息")}
            onClick={handleCopy}
            className="size-7 rounded-lg text-muted-foreground hover:text-foreground"
          >
            {copied ? (
              <Check className="size-[15px]" strokeWidth={1.6} />
            ) : (
              <ActionCopyIcon className="size-[15px]" />
            )}
          </Button>
        </TooltipTrigger>
        <TooltipContent>{tr("复制消息")}</TooltipContent>
      </Tooltip>

      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={speaking ? tr("停止朗读") : tr("朗读回复")}
            aria-pressed={speaking}
            onClick={handleSpeak}
            className={cn(
              "size-7 rounded-lg text-muted-foreground hover:text-foreground",
              speaking && "bg-accent text-foreground"
            )}
          >
            <ActionSpeakIcon className="size-[15px]" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>
          {speaking ? tr("停止朗读") : tr("朗读回复")}
        </TooltipContent>
      </Tooltip>

      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={tr("有帮助")}
            aria-pressed={vote === "up"}
            onClick={() => handleVote("up")}
            className={cn(
              "size-7 rounded-lg text-muted-foreground hover:text-foreground",
              vote === "up" && "bg-accent text-foreground"
            )}
          >
            <ActionThumbUpIcon className="size-[15px]" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>{tr("有帮助")}</TooltipContent>
      </Tooltip>

      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={tr("待改进")}
            aria-pressed={vote === "down"}
            onClick={() => handleVote("down")}
            className={cn(
              "size-7 rounded-lg text-muted-foreground hover:text-foreground",
              vote === "down" && "bg-accent text-foreground"
            )}
          >
            <ActionThumbDownIcon className="size-[15px]" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>{tr("待改进")}</TooltipContent>
      </Tooltip>

      {onRegenerate && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={tr("重新生成")}
              onClick={onRegenerate}
              className="size-7 rounded-lg text-muted-foreground hover:text-foreground"
            >
              <ActionRefreshIcon className="size-[15px]" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>{tr("重新生成")}</TooltipContent>
        </Tooltip>
      )}

      {created && <RelativeTimestamp value={created} className="ml-1.5 text-xs leading-none" />}
    </div>
  )
}

export function UserMessageActions({
  text,
  created,
  onRetry,
  onEdit,
}: {
  text: string
  created: string | null
  onRetry?: () => void
  onEdit?: () => void
}) {
  const [copied, setCopied] = React.useState(false)

  const handleCopy = () => {
    void copyText(text, tr("已复制消息"))
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1600)
  }

  return (
    <div className="flex h-7 items-center gap-0 text-muted-foreground">
      {created && <RelativeTimestamp value={created} className="mr-1.5 text-xs leading-none" />}
      {onRetry && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={tr("重新发送")}
              onClick={onRetry}
              className="size-7 rounded-lg text-muted-foreground hover:text-foreground"
            >
              <ActionRefreshIcon className="size-[15px]" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>{tr("重新发送")}</TooltipContent>
        </Tooltip>
      )}
      {onEdit && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={tr("编辑消息")}
              onClick={onEdit}
              className="size-7 rounded-lg text-muted-foreground hover:text-foreground"
            >
              <Pencil className="size-[14px]" strokeWidth={1.6} />
            </Button>
          </TooltipTrigger>
          <TooltipContent>{tr("编辑消息")}</TooltipContent>
        </Tooltip>
      )}
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={tr("复制消息")}
            onClick={handleCopy}
            className="size-7 rounded-lg text-muted-foreground hover:text-foreground"
          >
            {copied ? (
              <Check className="size-[15px]" strokeWidth={1.6} />
            ) : (
              <ActionCopyIcon className="size-[15px]" />
            )}
          </Button>
        </TooltipTrigger>
        <TooltipContent>{tr("复制消息")}</TooltipContent>
      </Tooltip>
    </div>
  )
}

const DEMO_MODELS: ModelCard[] = [
  { id: "claude-sonnet-4-5", display_name: "Claude Sonnet 4.5" },
  { id: "claude-opus-4-5", display_name: "Claude Opus 4.5" },
  { id: "gpt-5.1", display_name: "GPT-5.1" },
  { id: "gemini-2.5-pro", display_name: "Gemini 2.5 Pro" },
]

let demoChatModel: string = DEMO_MODELS[0].id
const demoModelListeners = new Set<() => void>()

function subscribeDemoModel(listener: () => void) {
  demoModelListeners.add(listener)
  return () => {
    demoModelListeners.delete(listener)
  }
}

function getDemoModel() {
  return demoChatModel
}

function setDemoModel(value: string) {
  demoChatModel = value
  for (const fn of demoModelListeners) fn()
}

export function ChatModelSelector({ live }: { live: boolean }) {
  const qc = useQueryClient()
  const demoSelected = React.useSyncExternalStore(
    subscribeDemoModel,
    getDemoModel,
    getDemoModel
  )

  const accountQuery = useQuery({
    queryKey: ["account"],
    queryFn: () => api<Account>("/api/account"),
    enabled: live,
    staleTime: 60_000,
  })

  const updateModel = useMutation({
    mutationFn: (value: string | null) =>
      api(MODEL_ENDPOINT.chat, {
        method: "PUT",
        body: { model: value },
      }),
    onSuccess: () => {
      toast.success(tr("已切换对话模型"))
      void qc.invalidateQueries({ queryKey: ["account"] })
    },
    onError: (e) => toast.error(errorText(e)),
  })

  const models = live ? accountQuery.data?.models : undefined
  const choices: ModelCard[] = live ? (models?.choices ?? []) : DEMO_MODELS
  const defaultName = live
    ? models?.deployment_default || "Auto"
    : DEMO_MODELS[0].display_name
  const defaultChoice = choices.find(
    (c) =>
      c.id === models?.deployment_default ||
      c.display_name === models?.deployment_default
  )
  const selectedId = live
    ? (models?.chat ?? defaultChoice?.id ?? "")
    : demoSelected

  const activeLabel =
    choices.find((c) => c.id === selectedId)?.display_name ??
    models?.unavailable?.chat?.display_name ??
    (selectedId || defaultName)

  const canSelect = choices.length > 0

  if (!canSelect) {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-muted-foreground">
        <span>{activeLabel}</span>
      </span>
    )
  }

  const handleSelect = (choice: ModelCard) => {
    if (live) {
      const isDeploymentDefault =
        choice.id === models?.deployment_default ||
        choice.display_name === models?.deployment_default
      if (isDeploymentDefault) {
        if (models?.chat !== null) updateModel.mutate(null)
        return
      }
      if (choice.id !== selectedId) updateModel.mutate(choice.id)
    } else {
      if (choice.id === selectedId) return
      setDemoModel(choice.id)
      const label = choice.display_name
      toast.success(tr("已切换对话模型：{0}", [label]))
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={updateModel.isPending}
          aria-label={tr("选择对话模型")}
          className="h-7 gap-1 px-2 text-xs font-medium text-foreground/80 hover:text-foreground"
        >
          <span className="max-w-[160px] truncate">{activeLabel}</span>
          <ChevronDown className="size-3 text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" side="top" className="w-52">
        {choices.map((choice) => (
          <DropdownMenuItem
            key={choice.id}
            onSelect={() => handleSelect(choice)}
            className="flex items-center justify-between gap-2"
          >
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="truncate">{choice.display_name}</span>
              {(live
                ? choice.id === models?.deployment_default ||
                  choice.display_name === models?.deployment_default
                : choice.id === DEMO_MODELS[0].id) && (
                <span className="shrink-0 text-xs text-muted-foreground">
                  {tr("默认")}
                </span>
              )}
            </span>
            {selectedId === choice.id && (
              <Check className="size-3.5 shrink-0" />
            )}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}


const INSPECTOR_URL_RE = /https?:\/\/[^\s<>()[\]"'`]+/g

function extractTaskIdFromSession(sessionId: string, kind: SessionKind): string | null {
  if (kind !== "task") return null
  const match = sessionId.match(/(?:^|:)task:([^:]+)$/)
  return match?.[1] ?? null
}

function extractSessionLinks(messages: SessionMessage[]): Array<{ url: string; host: string; label: string }> {
  const seen = new Set<string>()
  const out: Array<{ url: string; host: string; label: string }> = []
  for (const m of messages) {
    if (m.sources) {
      for (const s of m.sources) {
        if (!s.url || seen.has(s.url)) continue
        seen.add(s.url)
        out.push({ url: s.url, host: s.domain || s.url, label: s.title || s.domain || s.url })
      }
    }
    const matches = m.text.match(INSPECTOR_URL_RE) ?? []
    for (const raw of matches) {
      const url = raw.replace(/[.,;:!?)\]}]+$/, "")
      if (!url || seen.has(url)) continue
      seen.add(url)
      try {
        const parsed = new URL(url)
        const path = parsed.pathname === "/" ? "" : parsed.pathname
        out.push({
          url,
          host: parsed.hostname.replace(/^www\./, ""),
          label: `${parsed.hostname.replace(/^www\./, "")}${path}`,
        })
      } catch {
        // skip invalid URLs
      }
    }
  }
  return out.slice(0, 12)
}

function summarizeOutlinePrompt(text: string): string {
  const cleaned = text
    .replace(/^##\s*Voice conversation context[\s\S]*?(?:\n\s*\n|$)/i, "")
    .replace(/^Title:\s*/i, "")
    .replace(/^#+\s*/gm, "")
    .replace(/\s+/g, " ")
    .trim()
  return cleaned || text.replace(/\s+/g, " ").trim()
}

function formatTranscriptMarkdown(title: string, messages: SessionMessage[]): string {
  const lines: string[] = [`# ${title}`, ""]
  for (const m of messages) {
    const who = m.role === "user" ? m.speaker || tr("你") : "Stevin"
    const time = m.created ? ` (${when(m.created)})` : ""
    lines.push(`### ${who}${time}`, "", m.text.trim(), "")
  }
  return lines.join("\n")
}

export function SessionInspectorPanel({
  sessionId,
  title,
  kind,
  channel,
  live = true,
  messageCount,
  firstAt,
  lastAt,
  messages,
  activeMessageId,
  onJumpToMessage,
  onClose,
}: {
  sessionId: string
  title?: string
  kind: SessionKind
  channel: SessionChannel
  live?: boolean
  messageCount: number
  firstAt?: string | null
  lastAt?: string | null
  messages: SessionMessage[]
  activeMessageId?: number | null
  onJumpToMessage?: (id: number) => void
  onClose?: () => void
}) {
  const [outlineQuery, setOutlineQuery] = React.useState("")
  const [copiedTranscript, setCopiedTranscript] = React.useState(false)

  const info = React.useMemo(
    () => buildSessionInspector(sessionId, messages),
    [sessionId, messages]
  )

  const taskId = React.useMemo(
    () => extractTaskIdFromSession(sessionId, kind),
    [sessionId, kind]
  )

  const taskDetailQuery = useQuery({
    queryKey: ["tasks", "detail", taskId],
    queryFn: () => api<CoreTaskDetail>(`/api/tasks/${encodeURIComponent(taskId!)}`),
    enabled: live && !!taskId,
    retry: false,
    staleTime: 30_000,
  })
  const linkedTask = taskDetailQuery.data ? toTask(taskDetailQuery.data) : null

  const outlineItems = React.useMemo(() => {
    const list: Array<{ id: number; index: number; prompt: string; time: string }> = []
    let turn = 0
    for (const m of messages) {
      if (m.role !== "user") continue
      turn += 1
      const compact = summarizeOutlinePrompt(m.text)
      if (!compact) continue
      const t = m.created ? dayTime(m.created)?.time ?? "" : ""
      list.push({ id: m.id, index: turn, prompt: compact, time: t })
    }
    return list
  }, [messages])

  const filteredOutline = React.useMemo(() => {
    const q = outlineQuery.trim().toLowerCase()
    if (!q) return outlineItems
    return outlineItems.filter((item) => item.prompt.toLowerCase().includes(q))
  }, [outlineItems, outlineQuery])

  const participants = React.useMemo(() => {
    const set = new Set<string>()
    for (const m of messages) {
      if (m.speaker && m.speaker.trim()) set.add(m.speaker.trim())
    }
    return Array.from(set)
  }, [messages])

  const links = React.useMemo(() => extractSessionLinks(messages), [messages])

  const hasUsageItems =
    info.artifacts.length > 0 || info.tools.length > 0 || info.skills.length > 0

  const handleCopyTranscript = () => {
    const md = formatTranscriptMarkdown(title || sessionId, messages)
    void (async () => {
      try {
        await navigator.clipboard.writeText(md)
        setCopiedTranscript(true)
        toast.success(tr("已复制全文"))
        window.setTimeout(() => setCopiedTranscript(false), 1800)
      } catch {
        toast.error(tr("复制失败，请重试"))
      }
    })()
  }

  const handleExportMarkdown = () => {
    const md = formatTranscriptMarkdown(title || sessionId, messages)
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    const safeName = (title || sessionId).replace(/[\\/:*?"<>|]+/g, "-").slice(0, 60)
    a.href = url
    a.download = `${safeName || "session"}.md`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
    toast.success(tr("已导出 Markdown"))
  }

  return (
    <aside className="hidden w-72 shrink-0 flex-col overflow-y-auto border-l bg-background px-5 py-4 lg:flex">
      {/* 1. Session overview & actions */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-foreground">
            {tr("会话信息")}
          </span>
          {onClose && (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label={tr("关闭详情")}
              onClick={onClose}
              className="-mr-1.5 size-6 rounded-md text-muted-foreground hover:text-foreground"
            >
              <X className="size-3.5" />
            </Button>
          )}
        </div>

        <div className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 text-xs">
          <span className="shrink-0 whitespace-nowrap text-muted-foreground">
            {tr("类型|对话")}
          </span>
          <span className="inline-flex min-w-0 items-center justify-end gap-1 truncate text-right text-foreground">
            <span className="truncate">{sessionKindLabel(kind)}</span>
            <span className="text-muted-foreground">·</span>
            <SessionChannelIcon channel={channel} className="size-3.5 shrink-0" />
            <span className="truncate">{sessionChannelLabel(channel)}</span>
          </span>

          <span className="shrink-0 whitespace-nowrap text-muted-foreground">
            {tr("消息数")}
          </span>
          <span className="text-right text-foreground tabular-nums">
            {tr("{0} 条", [messageCount])}
          </span>

          {firstAt && (
            <>
              <span className="shrink-0 whitespace-nowrap text-muted-foreground">
                {tr("开始时间")}
              </span>
              <When
                value={firstAt}
                exact
                className="text-right text-foreground tabular-nums"
              />
            </>
          )}

          {lastAt && (
            <>
              <span className="shrink-0 whitespace-nowrap text-muted-foreground">
                {tr("最近活跃")}
              </span>
              <When
                value={lastAt}
                exact
                className="text-right text-foreground tabular-nums"
              />
            </>
          )}

          <span className="shrink-0 whitespace-nowrap text-muted-foreground">
            {tr("可见范围")}
          </span>
          <span className="inline-flex items-center justify-end gap-1 whitespace-nowrap text-foreground">
            <Lock className="size-3 shrink-0 text-muted-foreground" />
            <span>{tr("仅本人可见")}</span>
          </span>

          {taskId && (
            <>
              <span className="shrink-0 whitespace-nowrap text-muted-foreground">
                {tr("关联任务")}
              </span>
              <a
                href={pathOf(`activity/${encodeURIComponent(taskId)}`)}
                className="inline-flex items-center justify-end gap-1 text-right text-foreground underline-offset-4 hover:underline"
              >
                <span>
                  {linkedTask ? STATUS_LABEL[linkedTask.status] : tr("查看任务")}
                </span>
                <ArrowUpRight className="size-3 shrink-0 text-muted-foreground" />
              </a>
            </>
          )}
        </div>

        {messages.length > 0 && (
          <div className="grid grid-cols-2 gap-1.5 pt-0.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleCopyTranscript}
              className="h-7 gap-1.5 rounded-lg px-2 text-xs font-normal text-muted-foreground hover:text-foreground"
            >
              {copiedTranscript ? (
                <Check className="size-3.5 shrink-0" />
              ) : (
                <Copy className="size-3.5 shrink-0" />
              )}
              <span className="truncate">{tr("复制全文")}</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleExportMarkdown}
              className="h-7 gap-1.5 rounded-lg px-2 text-xs font-normal text-muted-foreground hover:text-foreground"
            >
              <Download className="size-3.5 shrink-0" />
              <span className="truncate">{tr("导出 Markdown")}</span>
            </Button>
          </div>
        )}
      </div>

      {/* 2. Conversation outline (Orca-inspired quick jump list) */}
      {outlineItems.length > 0 && (
        <div className="mt-5 flex flex-col gap-2 border-t pt-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-foreground">
              {tr("对话目录")}
            </span>
            <span className="text-[11px] text-muted-foreground tabular-nums">
              {outlineItems.length}
            </span>
          </div>

          {outlineItems.length >= 5 && (
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2 size-3 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={outlineQuery}
                onChange={(e) => setOutlineQuery(e.target.value)}
                placeholder={tr("筛选提问…")}
                aria-label={tr("筛选提问…")}
                className="h-7 w-full rounded-lg border border-border/80 bg-transparent pr-2 pl-6.5 text-xs text-foreground placeholder:text-muted-foreground focus:border-ring/60 focus:outline-none"
              />
            </div>
          )}

          <div className="-mx-2 flex max-h-80 flex-col gap-0.5 overflow-y-auto px-0.5">
            {filteredOutline.length === 0 ? (
              <p className="px-2 py-2 text-xs text-muted-foreground">
                {tr("无匹配")}
              </p>
            ) : (
              filteredOutline.map((item) => {
                const active = activeMessageId === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onJumpToMessage?.(item.id)}
                    className={cn(
                      "flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors",
                      active
                        ? "bg-accent text-foreground"
                        : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
                    )}
                  >
                    <span className="mt-px shrink-0 text-[11px] text-muted-foreground/65 tabular-nums">
                      {item.index}.
                    </span>
                    <span className="line-clamp-2 min-w-0 flex-1 leading-snug">
                      {item.prompt}
                    </span>
                    {item.time && (
                      <span className="mt-px shrink-0 text-[11px] text-muted-foreground/60 tabular-nums">
                        {item.time}
                      </span>
                    )}
                  </button>
                )
              })
            )}
          </div>
        </div>
      )}

      {/* 3. Real extracted context: participants, links, artifacts/tools/skills (only when present) */}
      {participants.length > 0 && (
        <div className="mt-5 flex flex-col gap-2 border-t pt-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-foreground">
              {tr("参与成员")}
            </span>
            <span className="text-[11px] text-muted-foreground tabular-nums">
              {participants.length}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {participants.map((person) => (
              <span
                key={person}
                className="rounded-md bg-muted/70 px-2 py-0.5 text-xs text-foreground/85"
              >
                {person}
              </span>
            ))}
          </div>
        </div>
      )}

      {links.length > 0 && (
        <div className="mt-5 flex flex-col gap-2 border-t pt-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-foreground">
              {tr("相关链接")}
            </span>
            <span className="text-[11px] text-muted-foreground tabular-nums">
              {links.length}
            </span>
          </div>
          <div className="flex flex-col gap-1">
            {links.map((link) => (
              <a
                key={link.url}
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                title={link.url}
                className="group flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground"
              >
                <Globe className="size-3 shrink-0 opacity-70" />
                <span className="min-w-0 flex-1 truncate">{link.label}</span>
                <ArrowUpRight className="size-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-70" />
              </a>
            ))}
          </div>
        </div>
      )}

      {hasUsageItems && (
        <div className="mt-5 flex flex-col gap-3 border-t pt-4 text-xs">
          <div className="text-xs font-medium text-foreground">
            {tr("本会话使用")}
          </div>

          {info.artifacts.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-muted-foreground">
                  <Paperclip className="size-3.5 shrink-0" />
                  <span>{tr("文档")}</span>
                </span>
                <span className="shrink-0 text-muted-foreground tabular-nums">
                  {info.artifacts.length}
                </span>
              </div>
              <div className="flex flex-col gap-1">
                {info.artifacts.map((art, idx) => (
                  <div
                    key={`${art.title}-${idx}`}
                    title={art.title}
                    className="truncate rounded-md bg-muted/60 px-2 py-1 font-medium text-foreground"
                  >
                    {art.title}
                  </div>
                ))}
              </div>
            </div>
          )}

          {info.tools.length > 0 && (
            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-muted-foreground">
                <Globe className="size-3.5 shrink-0" />
                <span>{tr("工具调用")}</span>
              </span>
              <span className="shrink-0 font-medium text-foreground tabular-nums">
                {tr("{0} 项", [info.tools.length])}
              </span>
            </div>
          )}

          {info.skills.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-muted-foreground">
                <BookOpen className="size-3.5 shrink-0" />
                <span>{tr("技能")}</span>
              </span>
              <div className="flex flex-wrap gap-1.5">
                {info.skills.map((skill) => (
                  <span
                    key={skill}
                    className="rounded-md bg-muted/70 px-1.5 py-0.5 font-mono text-[11px] text-foreground/80"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </aside>
  )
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

export type ComposerAttachment = {
  id: string
  kind: "file" | "library" | "skill"
  label: string
}

const QUICK_LIBRARY_DOCS = [
  { id: "lib-renewal", label: "2026 Q2 企业续约台账" },
  { id: "lib-security", label: "客户安全合规清单" },
  { id: "lib-pricing", label: "产品定价与方案手册" },
  { id: "lib-weekly", label: "销售周报模板" },
]

const QUICK_CONNECTORS = [
  { id: "feishu", badge: "F", label: "飞书", connected: true },
  { id: "slack", badge: "S", label: "Slack", connected: true },
  { id: "google", badge: "G", label: "Google Workspace", connected: false },
]

const QUICK_SKILLS = [
  "deep-research",
  "feishu-sync",
  "renewal-brief",
  "weekly-summary",
  "skill-creator",
]

export function ComposerAttachmentPills({
  items,
  onRemove,
  className,
}: {
  items: ComposerAttachment[]
  onRemove: (id: string) => void
  className?: string
}) {
  if (items.length === 0) return null
  return (
    <div className={cn("flex flex-wrap items-center gap-1.5", className)}>
      {items.map((item) => (
        <span
          key={item.id}
          className="inline-flex max-w-[220px] items-center gap-1.5 rounded-lg border border-border/80 bg-muted/60 px-2 py-0.5 text-xs text-foreground"
        >
          {item.kind === "file" ? (
            <Paperclip className="size-3 shrink-0 text-muted-foreground" />
          ) : item.kind === "skill" ? (
            <FileCode2 className="size-3 shrink-0 text-muted-foreground" />
          ) : (
            <BookOpen className="size-3 shrink-0 text-muted-foreground" />
          )}
          <span className="truncate">{item.label}</span>
          <button
            type="button"
            onClick={() => onRemove(item.id)}
            aria-label={tr("移除")}
            className="ml-0.5 rounded p-0.5 text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
          >
            <X className="size-3" />
          </button>
        </span>
      ))}
    </div>
  )
}

export function ComposerAttachMenu({
  live,
  side = "bottom",
  buttonClassName,
  onAttach,
}: {
  live: boolean
  side?: "top" | "bottom"
  buttonClassName?: string
  onAttach?: (item: ComposerAttachment) => void
}) {
  const fileInputRef = React.useRef<HTMLInputElement>(null)
  const [skillQuery, setSkillQuery] = React.useState("")
  const [memoryOn, setMemoryOn] = React.useState(true)

  const filteredSkills = React.useMemo(() => {
    const q = skillQuery.trim().toLowerCase()
    if (!q) return QUICK_SKILLS
    return QUICK_SKILLS.filter((s) => s.toLowerCase().includes(q))
  }, [skillQuery])

  const emitAttach = (item: ComposerAttachment) => {
    if (onAttach) {
      onAttach(item)
    } else {
      toast.success(tr("已添加「{0}」", [item.label]))
    }
  }

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? [])
          for (const f of files) {
            emitAttach({
              id: `file:${f.name}:${f.size}:${Date.now()}`,
              kind: "file",
              label: f.name,
            })
          }
          e.target.value = ""
        }}
      />
      <DropdownMenu onOpenChange={(o) => !o && setSkillQuery("")}>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={tr("添加附件或工具")}
            className={cn(
              "size-8 rounded-lg text-muted-foreground hover:text-foreground data-[state=open]:bg-accent data-[state=open]:text-foreground",
              buttonClassName
            )}
          >
            <Plus className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          side={side}
          sideOffset={6}
          className="w-56"
        >
          <DropdownMenuItem
            onSelect={() => {
              if (live) {
                toast.info(tr("附件上传将在实时对话接入后开放"))
                return
              }
              fileInputRef.current?.click()
            }}
          >
            <Paperclip className="size-3.5 text-muted-foreground" />
            <span>{tr("上传或添加文件")}</span>
          </DropdownMenuItem>

          {!live && (
            <>
              <DropdownMenuSeparator />

              <DropdownMenuSub>
                <DropdownMenuSubTrigger className="[&>svg:last-child]:size-3.5 [&>svg:last-child]:text-muted-foreground">
                  <BookOpen className="size-3.5 text-muted-foreground" />
                  <span>{tr("资料库")}</span>
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent sideOffset={6} className="w-56">
                  {QUICK_LIBRARY_DOCS.map((doc) => (
                    <DropdownMenuItem
                      key={doc.id}
                      onSelect={() =>
                        emitAttach({
                          id: `lib:${doc.id}`,
                          kind: "library",
                          label: doc.label,
                        })
                      }
                    >
                      <FileText className="size-3.5 text-muted-foreground" />
                      <span className="truncate">{doc.label}</span>
                    </DropdownMenuItem>
                  ))}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => navigate("library")}>
                    <BookOpen className="size-3.5 text-muted-foreground" />
                    <span className="flex-1">{tr("管理资料库")}</span>
                    <ArrowUpRight className="size-3.5 text-muted-foreground" />
                  </DropdownMenuItem>
                </DropdownMenuSubContent>
              </DropdownMenuSub>

              <DropdownMenuSub>
                <DropdownMenuSubTrigger className="[&>svg:last-child]:size-3.5 [&>svg:last-child]:text-muted-foreground">
                  <Plug className="size-3.5 text-muted-foreground" />
                  <span>{tr("技能与工具")}</span>
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent sideOffset={6} className="w-60">
                  <div className="p-1">
                    <Input
                      value={skillQuery}
                      onChange={(e) => setSkillQuery(e.target.value)}
                      onKeyDown={(e) => e.stopPropagation()}
                      placeholder={tr("搜索技能与工具")}
                      className="h-7 text-xs"
                    />
                  </div>
                  <DropdownMenuSeparator />

                  {!skillQuery.trim() && (
                    <>
                      <DropdownMenuSub>
                        <DropdownMenuSubTrigger className="[&>svg:last-child]:ml-1 [&>svg:last-child]:size-3.5 [&>svg:last-child]:text-muted-foreground">
                          <Blocks className="size-3.5 text-muted-foreground" />
                          <span className="flex-1">{tr("连接器")}</span>
                          <span className="flex items-center gap-1">
                            {QUICK_CONNECTORS.slice(0, 2).map((c) => (
                              <span
                                key={c.id}
                                className="inline-flex size-4 items-center justify-center rounded border border-border/80 bg-muted text-[10px] font-medium text-muted-foreground"
                              >
                                {c.badge}
                              </span>
                            ))}
                          </span>
                        </DropdownMenuSubTrigger>
                        <DropdownMenuSubContent sideOffset={6} className="w-48">
                          {QUICK_CONNECTORS.map((c) => (
                            <DropdownMenuItem
                              key={c.id}
                              onSelect={() => navigate("mcps")}
                            >
                              <span className="inline-flex size-4 items-center justify-center rounded border border-border/80 bg-muted text-[10px] font-medium text-muted-foreground">
                                {c.badge}
                              </span>
                              <span className="flex-1">{c.label}</span>
                              {c.connected && <Check className="size-3.5" />}
                            </DropdownMenuItem>
                          ))}
                          <DropdownMenuSeparator />
                          <DropdownMenuItem onSelect={() => navigate("mcps")}>
                            <Blocks className="size-3.5 text-muted-foreground" />
                            <span className="flex-1">
                              {tr("管理 MCP 连接器")}
                            </span>
                            <ArrowUpRight className="size-3.5 text-muted-foreground" />
                          </DropdownMenuItem>
                        </DropdownMenuSubContent>
                      </DropdownMenuSub>
                      <DropdownMenuSeparator />
                    </>
                  )}

                  {filteredSkills.length === 0 ? (
                    <p className="px-2 py-1.5 text-xs text-muted-foreground">
                      {tr("没有匹配的技能")}
                    </p>
                  ) : (
                    filteredSkills.map((skill) => (
                      <DropdownMenuItem
                        key={skill}
                        onSelect={() =>
                          emitAttach({
                            id: `skill:${skill}`,
                            kind: "skill",
                            label: skill,
                          })
                        }
                      >
                        <FileCode2 className="size-3.5 text-muted-foreground" />
                        <span className="truncate">{skill}</span>
                      </DropdownMenuItem>
                    ))
                  )}

                  <DropdownMenuSeparator />

                  <DropdownMenuItem onSelect={() => navigate("skills")}>
                    <Plug className="size-3.5 text-muted-foreground" />
                    <span className="flex-1">{tr("添加或管理技能")}</span>
                    <ArrowUpRight className="size-3.5 text-muted-foreground" />
                  </DropdownMenuItem>
                </DropdownMenuSubContent>
              </DropdownMenuSub>

              <DropdownMenuSeparator />

              <DropdownMenuItem
                onSelect={(e) => {
                  e.preventDefault()
                  setMemoryOn((v) => {
                    const next = !v
                    toast.info(
                      next ? tr("已开启会话记忆") : tr("已关闭会话记忆")
                    )
                    return next
                  })
                }}
              >
                <Brain className="size-3.5 text-muted-foreground" />
                <span className="flex-1">{tr("记忆")}</span>
                {memoryOn && <Check className="size-3.5" />}
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  )
}

export function SessionReplyComposer({ live }: { live: boolean }) {
  return (
    <div className="shrink-0 bg-background px-6 pt-1 pb-3">
      <div className="mx-auto w-full max-w-[740px]">
        <div className="border-t border-border/70" />
        <div className="mt-2 flex items-center justify-between gap-2 px-1 text-xs text-muted-foreground">
          <div className="flex items-center gap-0.5">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={tr("实时对话")}
                  onClick={() => navigate("live")}
                  className="size-7 text-muted-foreground hover:text-foreground"
                >
                  <Mic className="size-3.5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{tr("实时对话")}</TooltipContent>
            </Tooltip>
          </div>

          <span className="hidden truncate sm:inline">
            {live ? (
              <span className="inline-flex items-center gap-1">
                <Lock className="size-3 shrink-0" />
                <span>{tr("历史对话仅供查看与搜索 · 仅本人可见")}</span>
              </span>
            ) : (
              tr("Stevin 可能会出错，请核对重要信息。")
            )}
          </span>
        </div>
      </div>
    </div>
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
      <div
        ref={clipRef}
        className={cn(
          !expanded && "max-h-44 overflow-hidden",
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
