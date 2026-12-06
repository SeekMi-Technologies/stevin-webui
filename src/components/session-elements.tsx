import * as React from "react"
import {
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  FileText,
  Globe,
  LoaderCircle,
  Lock,
  MessageSquare,
  Paperclip,
  Pencil,
  Phone,
  RotateCw,
  Search,
  ThumbsDown,
  ThumbsUp,
  Volume2,
  Wrench,
} from "lucide-react"

import { BRAND_ICONS, BrandIcon } from "@/components/brand-icon"
import { Markdown } from "@/components/markdown"
import { Button } from "@/components/ui/button"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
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
import { lang, tr } from "@/i18n"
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
  type SessionToolStep,
} from "@/lib/sessions"
import { stamp } from "@/lib/time"
import { toast } from "@/lib/toast"
import { cn } from "@/lib/utils"

function copyText(text: string, done: string) {
  void navigator.clipboard?.writeText(text).then(
    () => toast.success(done),
    () => toast.error(tr("复制失败"))
  )
}
function stepIcon(kind: SessionToolStep["icon"]) {
  switch (kind) {
    case "search":
      return <Search className="size-3.5" />
    case "doc":
      return <FileText className="size-3.5" />
    case "code":
      return <Code2 className="size-3.5" />
    case "globe":
      return <Globe className="size-3.5" />
    default:
      return <Wrench className="size-3.5" />
  }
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

  return (
    <Trace>
      <TraceCollapsible open={isOpen} onOpenChange={setOpen}>
        <TraceCollapsibleTrigger>
          <TraceLine status={reasoning.streaming ? "running" : undefined}>
            <TraceTitle>{label}</TraceTitle>
          </TraceLine>
        </TraceCollapsibleTrigger>
        <TraceCollapsibleContent>
          <p className="text-xs leading-relaxed whitespace-pre-wrap text-muted-foreground">
            {reasoning.text}
          </p>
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
                className="flex items-center gap-2.5 px-3 py-2 text-xs transition-colors hover:bg-muted/35"
              >
                <span className="shrink-0 text-muted-foreground">
                  {step.status === "running" ? (
                    <LoaderCircle className="size-3.5 animate-spin" />
                  ) : (
                    stepIcon(step.icon)
                  )}
                </span>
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
                  <span className="shrink-0 font-medium text-destructive">
                    {tr("失败")}
                  </span>
                )}
                {step.duration && (
                  <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">
                    {step.duration}
                  </span>
                )}
                <ChevronRight className="size-3.5 shrink-0 text-muted-foreground/60" />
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
        <span
          className={cn(
            "cursor-default text-xs text-muted-foreground/80 tabular-nums",
            className
          )}
        >
          <When value={value} />
        </span>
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
}: {
  text: string
  created: string | null
  onRegenerate?: () => void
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
    <div className="flex items-center gap-0.5 pt-1 text-muted-foreground">
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={tr("复制消息")}
            onClick={handleCopy}
            className="size-7 text-muted-foreground hover:text-foreground"
          >
            {copied ? (
              <Check className="size-3.5" />
            ) : (
              <Copy className="size-3.5" />
            )}
          </Button>
        </TooltipTrigger>
        <TooltipContent>{tr("复制消息")}</TooltipContent>
      </Tooltip>

      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={speaking ? tr("停止朗读") : tr("朗读回复")}
            aria-pressed={speaking}
            onClick={handleSpeak}
            className={cn(
              "size-7 text-muted-foreground hover:text-foreground",
              speaking && "bg-accent text-foreground"
            )}
          >
            <Volume2 className="size-3.5" />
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
            size="icon-sm"
            aria-label={tr("有帮助")}
            aria-pressed={vote === "up"}
            onClick={() => handleVote("up")}
            className={cn(
              "size-7 text-muted-foreground hover:text-foreground",
              vote === "up" && "bg-accent text-foreground"
            )}
          >
            <ThumbsUp className="size-3.5" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>{tr("有帮助")}</TooltipContent>
      </Tooltip>

      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={tr("待改进")}
            aria-pressed={vote === "down"}
            onClick={() => handleVote("down")}
            className={cn(
              "size-7 text-muted-foreground hover:text-foreground",
              vote === "down" && "bg-accent text-foreground"
            )}
          >
            <ThumbsDown className="size-3.5" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>{tr("待改进")}</TooltipContent>
      </Tooltip>

      {onRegenerate && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={tr("重新生成")}
              onClick={onRegenerate}
              className="size-7 text-muted-foreground hover:text-foreground"
            >
              <RotateCw className="size-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>{tr("重新生成")}</TooltipContent>
        </Tooltip>
      )}

      {created && <RelativeTimestamp value={created} className="ml-1.5" />}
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
    <div className="flex items-center gap-0.5 text-muted-foreground">
      {created && <RelativeTimestamp value={created} className="mr-1.5" />}
      {onRetry && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={tr("重新发送")}
              onClick={onRetry}
              className="size-7 text-muted-foreground hover:text-foreground"
            >
              <RotateCw className="size-3.5" />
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
              size="icon-sm"
              aria-label={tr("编辑消息")}
              onClick={onEdit}
              className="size-7 text-muted-foreground hover:text-foreground"
            >
              <Pencil className="size-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>{tr("编辑消息")}</TooltipContent>
        </Tooltip>
      )}
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={tr("复制消息")}
            onClick={handleCopy}
            className="size-7 text-muted-foreground hover:text-foreground"
          >
            {copied ? (
              <Check className="size-3.5" />
            ) : (
              <Copy className="size-3.5" />
            )}
          </Button>
        </TooltipTrigger>
        <TooltipContent>{tr("复制消息")}</TooltipContent>
      </Tooltip>
    </div>
  )
}

export function SessionInspectorPanel({
  sessionId,
  kind,
  channel,
  messageCount,
  firstAt,
  lastAt,
  messages,
}: {
  sessionId: string
  kind: SessionKind
  channel: SessionChannel
  messageCount: number
  firstAt?: string | null
  lastAt?: string | null
  messages: SessionMessage[]
}) {
  const [progressOpen, setProgressOpen] = React.useState(true)
  const info = React.useMemo(
    () => buildSessionInspector(sessionId, messages),
    [sessionId, messages]
  )

  return (
    <aside className="hidden w-72 shrink-0 flex-col overflow-y-auto border-l bg-background px-5 py-4 lg:flex">
      {info.progress.length > 0 && (
        <Collapsible open={progressOpen} onOpenChange={setProgressOpen}>
          <CollapsibleTrigger className="flex items-center gap-1.5 text-xs font-medium text-foreground hover:text-foreground/80">
            <span>{tr("进度")}</span>
            <ChevronDown
              className={cn(
                "size-3.5 text-muted-foreground transition-transform duration-150",
                !progressOpen && "-rotate-90"
              )}
            />
          </CollapsibleTrigger>
          <CollapsibleContent className="mt-3">
            <div className="relative flex flex-col gap-3 pl-5">
              <div className="absolute top-1.5 bottom-1.5 left-[5px] w-px bg-border" />
              {info.progress.map((step, idx) => (
                <div
                  key={idx}
                  className="relative flex items-center gap-2 text-sm"
                >
                  {step.status === "active" && (
                    <span className="absolute -left-[18px] size-2 rounded-full bg-foreground/60 ring-2 ring-background" />
                  )}
                  <span
                    className={cn(
                      "leading-snug",
                      step.status === "active"
                        ? "font-medium text-foreground"
                        : "text-muted-foreground"
                    )}
                  >
                    {step.label}
                  </span>
                </div>
              ))}
            </div>
          </CollapsibleContent>
        </Collapsible>
      )}

      <div
        className={cn(
          "flex flex-col gap-3.5",
          info.progress.length > 0 && "mt-6 border-t pt-5"
        )}
      >
        <div className="text-xs font-medium text-foreground">
          {tr("本会话使用")}
        </div>

        {(info.artifacts.length > 0 ||
          info.tools.length > 0 ||
          info.skills.length > 0) && (
          <div className="flex flex-col gap-3 text-xs">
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

        <div className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2.5 border-t pt-3.5 text-xs">
          <span className="shrink-0 whitespace-nowrap text-muted-foreground">
            {tr("类型|对话")}
          </span>
          <span className="min-w-0 truncate text-right text-foreground">
            {sessionKindLabel(kind)} ·{" "}
            <span className="inline-flex items-center gap-1">
              <SessionChannelIcon channel={channel} className="size-3.5" />
              {sessionChannelLabel(channel)}
            </span>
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
        </div>
      </div>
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
