import { useEffect, useState } from "react"
import { AudioLines, BookOpen, ChevronLeft, ChevronRight, Ellipsis, Headphones, Mic, MicOff, Phone, PhoneOff } from "lucide-react"
import { toast } from "sonner"

import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Kbd } from "@/components/ui/kbd"
import { Message, MessageAvatar, MessageContent, MessageGroup, MessageHeader } from "@/components/ui/message"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Spinner } from "@/components/ui/spinner"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Toggle } from "@/components/ui/toggle"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { StatusBadge } from "@/components/status"
import { cn } from "@/lib/utils"
import { liveAsks, transcript } from "@/data"

type State = "idle" | "connecting" | "live"

export function LivePage() {
  const [state, setState] = useState<State>("live")
  const [view, setView] = useState("voice")
  const [muted, setMuted] = useState(false)
  const [hifi, setHifi] = useState(false)
  const [secs, setSecs] = useState(47)
  const [asks, setAsks] = useState(liveAsks)
  const [at, setAt] = useState(0)

  useEffect(() => {
    const on = () => setMuted((m) => !m)
    window.addEventListener("hl:mute", on)
    return () => window.removeEventListener("hl:mute", on)
  }, [])
  useEffect(() => {
    if (state !== "live") return
    const t = setInterval(() => setSecs((s) => s + 1), 1000)
    return () => clearInterval(t)
  }, [state])

  const start = () => {
    setState("connecting")
    setTimeout(() => { setSecs(0); setState("live") }, 1200)
  }
  const answer = (ok: boolean) => {
    toast(ok ? "已确认，正在执行" : "已放弃，什么都没做", { description: asks[at].title })
    const next = asks.filter((_, i) => i !== at)
    setAsks(next)
    setAt((a) => Math.min(a, Math.max(0, next.length - 1)))
  }
  const clock = `${String(Math.floor(secs / 60)).padStart(2, "0")}:${String(secs % 60).padStart(2, "0")}`
  const lastYou = [...transcript].reverse().find((l) => l.who === "you")
  const lastSaid = [...transcript].reverse().find((l) => l.who === "assistant")
  const lastWork = [...transcript].reverse().find((l) => l.who === "work")

  return (
    <Card className="min-h-[calc(100svh-8rem)] w-full">
      <CardHeader className="border-b">
        <CardTitle className="flex items-center gap-2">
          语音会话
          {state === "live" && <StatusBadge tone="running">进行中</StatusBadge>}
          {state === "connecting" && <StatusBadge tone="info">连接中</StatusBadge>}
          {state === "live" && <span className="font-mono text-xs font-normal text-muted-foreground tabular-nums">{clock}</span>}
        </CardTitle>
        <CardAction className="flex items-center gap-2">
          <Tabs value={view} onValueChange={setView}>
            <TabsList>
              <TabsTrigger value="voice"><AudioLines />语音</TabsTrigger>
              <TabsTrigger value="transcript"><BookOpen />文字记录</TabsTrigger>
            </TabsList>
          </Tabs>
          {state === "idle" && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="更多"><Ellipsis /></Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64">
                <DropdownMenuCheckboxItem checked={hifi} onCheckedChange={setHifi}><Headphones />高保真音频</DropdownMenuCheckboxItem>
                <DropdownMenuSeparator />
                <DropdownMenuLabel>电话接入</DropdownMenuLabel>
                <DropdownMenuItem><Phone />+86 400 820 1688</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </CardAction>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col">
        {view === "voice" ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-8 py-10 text-center">
            {/* The voice: five plain bars that move while the session is live (still and faint
                when muted or idle). Motion is off for anyone who asked their system for less. */}
            <div className="flex flex-col items-center gap-4">
              <div className="flex h-10 items-center gap-1.5" aria-hidden="true">
                {[0, 1, 2, 3, 4].map((i) => (
                  <span key={i} className={cn("h-2 w-1.5 rounded-full bg-foreground",
                    state === "live" && !muted ? "motion-safe:animate-voice-bar" : "opacity-30")}
                    style={{ animationDelay: `${[0, 0.18, 0.36, 0.12, 0.3][i]}s` }} />
                ))}
              </div>
              <p className="text-xs text-muted-foreground">{state === "live" ? (muted ? "已静音" : "正在听…") : state === "connecting" ? "连接中…" : "未开始"}</p>
            </div>
            {state === "live" ? (
              <div className="flex max-w-md flex-col gap-2">
                <p className="text-sm text-muted-foreground">你：{lastYou?.text}</p>
                <Badge variant="secondary" className="mx-auto"><Spinner className="size-3" />{lastWork?.text}</Badge>
                <p className="text-base">{lastSaid?.text}</p>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">点「开始对话」，直接跟 Stevin 说要做什么。</p>
            )}
          </div>
        ) : (
          <ScrollArea className="h-[420px] pr-3">
            <MessageGroup className="gap-4 py-4">
              {transcript.map((l, i) =>
                l.who === "work" ? (
                  <div key={i} className="flex justify-center">
                    <Badge variant="secondary"><Spinner className="size-3" />{l.text}</Badge>
                  </div>
                ) : (
                  <Message key={i} align={l.who === "you" ? "end" : "start"}>
                    <MessageAvatar>
                      <Avatar><AvatarFallback>{l.who === "you" ? "陈" : "S"}</AvatarFallback></Avatar>
                    </MessageAvatar>
                    <MessageContent>
                      <MessageHeader>{l.who === "you" ? "陈思远" : "Stevin"} · {l.at}</MessageHeader>
                      <p className={cn("w-fit max-w-[80%] rounded-xl px-3 py-2", l.who === "you" ? "bg-primary text-primary-foreground" : "bg-muted")}>{l.text}</p>
                    </MessageContent>
                  </Message>
                ),
              )}
            </MessageGroup>
          </ScrollArea>
        )}
      </CardContent>

      {state === "live" && asks.length > 0 && (
        <div className="px-4">
          {/* A neutral card that floats over the session: the one colour is the amber dot that
              says something is waiting on you; the queue's place is a quiet 1 / 3 with its arrows. */}
          <Card className="bg-popover shadow-md">
            <CardHeader>
              <CardDescription className="flex items-center gap-2 text-xs">
                <span className="size-1.5 rounded-full bg-chart-3" aria-hidden="true" />
                <span className="font-medium text-foreground">等你确认</span>
              </CardDescription>
              <CardTitle className="text-base">{asks[at].title}</CardTitle>
              <CardAction className="flex items-center gap-1">
                {asks.length > 1 && <>
                  <Button variant="ghost" size="icon-sm" disabled={at === 0} onClick={() => setAt(at - 1)} aria-label="上一个"><ChevronLeft /></Button>
                  <span className="text-xs text-muted-foreground tabular-nums">{at + 1} / {asks.length}</span>
                  <Button variant="ghost" size="icon-sm" disabled={at === asks.length - 1} onClick={() => setAt(at + 1)} aria-label="下一个"><ChevronRight /></Button>
                </>}
              </CardAction>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <p className="text-text-secondary">{asks[at].detail}</p>
              <code className="w-fit rounded-md bg-muted px-2 py-0.5 font-mono text-xs text-muted-foreground">{asks[at].tool}</code>
            </CardContent>
            <CardFooter className="justify-between gap-2 border-t bg-transparent">
              <span className="text-xs text-muted-foreground">也可以直接说「好」或「不」</span>
              <div className="flex gap-2">
                <Button variant="ghost" size="sm" onClick={() => answer(false)}>放弃</Button>
                <Button size="sm" onClick={() => answer(true)}>确认</Button>
              </div>
            </CardFooter>
          </Card>
        </div>
      )}

      <CardFooter className="justify-center gap-3 border-t">
        {state === "idle" ? (
          <Button size="lg" onClick={start}>开始对话</Button>
        ) : state === "connecting" ? (
          <Button size="lg" disabled><Spinner data-icon="inline-start" />连接中</Button>
        ) : (
          <>
            <Tooltip>
              <TooltipTrigger asChild>
                <Toggle variant="outline" size="lg" pressed={muted} onPressedChange={setMuted} aria-label={muted ? "取消静音" : "静音"} className="rounded-full">
                  {muted ? <MicOff /> : <Mic />}
                </Toggle>
              </TooltipTrigger>
              <TooltipContent className="flex items-center gap-2">{muted ? "取消静音" : "静音"} <Kbd>M</Kbd></TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="destructive" size="icon-lg" className="rounded-full" aria-label="结束" onClick={() => setState("idle")}><PhoneOff /></Button>
              </TooltipTrigger>
              <TooltipContent>结束对话</TooltipContent>
            </Tooltip>
          </>
        )}
      </CardFooter>
    </Card>
  )
}
