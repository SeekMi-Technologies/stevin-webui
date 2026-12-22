// What a reply shows besides its text: reasoning, steps, sources, follow-ups and files.
import * as React from "react"
import { ArrowUpRight, Code2, Copy, FileSpreadsheet, FileText, Globe, LoaderCircle } from "lucide-react"
import { Markdown } from "@/components/markdown"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceLine,
  TraceTitle,
} from "@/components/ui/trace"
import { tr } from "@/i18n"
import { type SessionArtifact, type SessionReasoning, type SessionSource, type SessionSteps, type SessionSuggestion } from "@/lib/sessions"
import { cn } from "@/lib/utils"
import { copyText } from "@/components/session-message-actions"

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
