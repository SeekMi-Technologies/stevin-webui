// Under a message: copy, read aloud, thumbs, retry, and its time.
import * as React from "react"
import { Check, Pencil } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { lang, tr } from "@/i18n"
import { stamp, when } from "@/lib/time"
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

export function copyText(text: string, done: string) {
  void navigator.clipboard?.writeText(text).then(
    () => toast.success(done),
    () => toast.error(tr("复制失败"))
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
