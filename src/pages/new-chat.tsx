// "+ New" landing page: centered composer for starting a new conversation,
// aligned with Stevin's shadcn/ui design system and the sidebar Recents flow.

import * as React from "react"
import { ArrowUp, AudioLines, Mic } from "lucide-react"

import { StevinMark } from "@/components/brand"
import {
  ChatModelSelector,
  ComposerAttachmentPills,
  ComposerAttachMenu,
  type ComposerAttachment,
} from "@/components/session-elements"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { tr } from "@/i18n"
import { navigate, pathOf } from "@/lib/router"
import { createDemoSession } from "@/lib/sessions"
import { toast } from "@/lib/toast"
import { useSession } from "@/session"

function currentHour(timeZone?: string | null): number {
  if (timeZone) {
    try {
      const raw = new Intl.DateTimeFormat("en-US", {
        timeZone,
        hour: "numeric",
        hour12: false,
      }).format(new Date())
      const h = Number.parseInt(raw, 10)
      if (!Number.isNaN(h)) return h % 24
    } catch {
      // Fall back to browser local hour if the timezone string is invalid.
    }
  }
  return new Date().getHours()
}

function timeGreeting(hour: number, name?: string | null): string {
  const who = name?.trim()
  if (hour >= 5 && hour < 11) {
    return who ? tr("早上好，{0}", [who]) : tr("早上好")
  }
  if (hour >= 11 && hour < 14) {
    return who ? tr("中午好，{0}", [who]) : tr("中午好")
  }
  if (hour >= 14 && hour < 18) {
    return who ? tr("下午好，{0}", [who]) : tr("下午好")
  }
  return who ? tr("晚上好，{0}", [who]) : tr("晚上好")
}

export function NewChatPage() {
  const { live, me } = useSession()
  const zone = me.user.timezone || me.org_timezone || me.default_timezone
  const greeting = timeGreeting(currentHour(zone), me.user.name)
  const [text, setText] = React.useState("")
  const [attachments, setAttachments] = React.useState<ComposerAttachment[]>([])
  const textareaRef = React.useRef<HTMLTextAreaElement>(null)

  React.useLayoutEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = "auto"
    el.style.height = `${el.scrollHeight}px`
    if (el.selectionStart === el.value.length) {
      const vp = el.closest<HTMLElement>("[data-slot=scroll-area-viewport]")
      if (vp) vp.scrollTop = vp.scrollHeight
    }
  }, [text])

  const submit = React.useCallback(
    (value?: string) => {
      const prompt = (value ?? text).trim()
      if (!prompt) return
      if (live) {
        toast.info(tr("当前历史会话接口为只读，可前往「实时对话」发起语音或实时交流"))
        return
      }
      const created = createDemoSession(prompt)
      setText("")
      setAttachments([])
      navigate(`sessions/${encodeURIComponent(created.session_id)}`)
    },
    [live, text],
  )

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      submit()
    }
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 pb-16">
      <div className="w-full max-w-[600px]">
        <div className="mb-6 flex items-center justify-center gap-3">
          <StevinMark className="size-7 text-foreground" />
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            {greeting}
          </h1>
        </div>

        <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-xs transition-[border-color,box-shadow] focus-within:border-ring/60 focus-within:shadow-sm">
          <ComposerAttachmentPills
            items={attachments}
            onRemove={(id) =>
              setAttachments((prev) => prev.filter((item) => item.id !== id))
            }
            className="px-3.5 pt-3"
          />
          <ScrollArea className="max-h-[280px] w-full overflow-hidden [&>[data-slot=scroll-area-scrollbar]]:py-2 [&>[data-slot=scroll-area-viewport]]:max-h-[280px] [&>[data-slot=scroll-area-viewport]>div]:!block">
            <textarea
              ref={textareaRef}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={onKeyDown}
              rows={2}
              placeholder={tr("输入你想让 Stevin 帮忙处理的事…")}
              aria-label={tr("新建|对话")}
              className="block w-full resize-none overflow-hidden bg-transparent px-4 pt-3.5 pb-1.5 text-sm leading-relaxed text-foreground placeholder:text-muted-foreground focus:outline-none"
            />
          </ScrollArea>
          <div className="flex items-center justify-between px-2.5 pb-2.5">
            <div className="flex items-center gap-1">
              <ComposerAttachMenu
                live={live}
                side="bottom"
                onAttach={(item) =>
                  setAttachments((prev) =>
                    prev.some((x) => x.id === item.id) ? prev : [...prev, item],
                  )
                }
              />
            </div>

            <div className="flex items-center gap-1">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    asChild
                    variant="ghost"
                    size="icon-sm"
                    className="size-8 rounded-lg text-muted-foreground hover:text-foreground"
                  >
                    <a href={pathOf("live")} aria-label={tr("实时对话")}>
                      <Mic className="size-4" />
                    </a>
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{tr("实时对话")}</TooltipContent>
              </Tooltip>

              {text.trim() ? (
                <Button
                  type="button"
                  size="icon-sm"
                  className="size-8 rounded-lg"
                  onClick={() => submit()}
                  aria-label={tr("发送")}
                >
                  <ArrowUp className="size-4" />
                </Button>
              ) : (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      asChild
                      variant="ghost"
                      size="icon-sm"
                      className="size-8 rounded-lg text-muted-foreground hover:text-foreground"
                    >
                      <a href={pathOf("live")} aria-label={tr("进入语音对话")}>
                        <AudioLines className="size-4" />
                      </a>
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>{tr("进入语音对话")}</TooltipContent>
                </Tooltip>
              )}
            </div>
          </div>
        </div>

        <div className="mt-2 flex items-center justify-end px-1">
          <ChatModelSelector live={live} />
        </div>
      </div>
    </div>
  )
}
