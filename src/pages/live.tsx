import { useEffect, useMemo, useRef, useState } from "react"
import { ArrowDown, AudioLines, BookOpen, Check, ChevronLeft, ChevronRight, Circle, Ellipsis, Headphones, Mic, MicOff, Phone, PhoneOff } from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ButtonGroup, ButtonGroupText } from "@/components/ui/button-group"
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Item, ItemActions, ItemContent, ItemDescription, ItemFooter, ItemMedia, ItemTitle } from "@/components/ui/item"
import { Kbd } from "@/components/ui/kbd"
import { Message, MessageContent, MessageGroup, MessageHeader } from "@/components/ui/message"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Spinner } from "@/components/ui/spinner"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Toggle } from "@/components/ui/toggle"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { TopBar } from "@/components/top-bar"
import { cn } from "@/lib/utils"
import { earlierTranscript, liveAsks, transcript } from "@/data"
import { lang, tr } from "@/i18n"

type State = "idle" | "connecting" | "live"
// While a session is live, Stevin is doing one of four things, and the card says which:
// listening to you, working on what you asked, speaking back, or waiting for you to approve
// something before it acts.
type Phase = "listening" | "thinking" | "speaking" | "waiting"
type Turn = { you: string; work?: string; said: string }

// The demo replays the transcript turn by turn: your words come in while it listens, the work
// it started shows while it thinks, then its answer comes in while it speaks.
const TURNS: Turn[] = transcript.reduce<Turn[]>((turns, l) => {
  if (l.who === "you") turns.push({ you: l.text, said: "" })
  else if (l.who === "work") turns[turns.length - 1].work = l.text
  else turns[turns.length - 1].said = l.text
  return turns
}, [])

// Every transcript line with the turn it belongs to, so the record can follow the call.
const LINES = (() => {
  let t = -1
  return [
    ...earlierTranscript.map((l) => ({ ...l, turn: -1 })),
    ...transcript.map((l) => { if (l.who === "you") t++; return { ...l, turn: t } }),
  ]
})()

// A line in the pieces it streams in: words in English, characters and words in Chinese
// (Intl.Segmenter), each space riding on the word before it.
function pieces(text: string) {
  const out: string[] = []
  for (const { segment } of new Intl.Segmenter(lang === "en" ? "en" : "zh", { granularity: "word" }).segment(text)) {
    if (/^\s+$/.test(segment) && out.length) out[out.length - 1] += segment
    else out.push(segment)
  }
  return out
}

// Something Stevin started, as a step in the conversation (shadcn's Item): what it is doing,
// and how far it has got — running (spinner), waiting on your go-ahead (an amber dot), or done
// (check). In the record it is a full-width outlined row; under the voice, a compact pill.
type Step = "running" | "waiting" | "done"
const STEP_LABEL: Record<Step, string> = { running: tr("进行中"), waiting: tr("等你确认"), done: tr("已完成") }
function WorkStep({ text, step, compact }: { text: string; step: Step; compact?: boolean }) {
  const icon = step === "running" ? <Spinner />
    : step === "waiting" ? <Circle className="size-2.5! fill-chart-3 text-chart-3" />
    : <Check className="text-chart-2" />
  if (compact) return (
    <Item variant="muted" size="xs" className="mx-auto w-fit max-w-full flex-nowrap rounded-2xl px-3 py-1.5 text-left">
      <ItemMedia variant="icon">{icon}</ItemMedia>
      <ItemContent className="min-w-0"><ItemTitle className="w-full font-normal text-muted-foreground">{text}</ItemTitle></ItemContent>
    </Item>
  )
  return (
    <Item variant="outline" size="xs" className="flex-nowrap rounded-xl px-3 py-2">
      <ItemMedia variant="icon" className="size-5">{icon}</ItemMedia>
      <ItemContent className="min-w-0"><ItemTitle className="w-full font-normal">{text}</ItemTitle></ItemContent>
      <ItemActions className="shrink-0 text-xs text-muted-foreground">{STEP_LABEL[step]}</ItemActions>
    </Item>
  )
}

// The first n pieces of a line; each settles in from a soft blur as it arrives (plain under
// reduced motion). Only what has arrived is laid out, so the newest words are always on the
// bottom line and older lines rise into the fade above. Screen readers get the finished line
// from the live region instead.
function Words({ parts, n }: { parts: string[]; n: number }) {
  return <span aria-hidden="true">{parts.slice(0, n).map((w, i) => <span key={i} className="motion-safe:animate-word-in">{w}</span>)}</span>
}

const PHASE_LABEL: Record<Phase, string> = { listening: tr("在听"), thinking: tr("在处理"), speaking: tr("在说"), waiting: tr("等你确认") }
// The turn where Stevin asks before it acts (rescheduling the client weekly): when it has said
// so, the call waits on you, and what it wants to do takes the transcript's place.
const ASK_TURN = 1
const mmss = (secs: number) => `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`
const DELAY: Record<Phase, number[]> = {
  listening: [0, 0.18, 0.36, 0.12, 0.3],
  thinking: [0, 0.15, 0.3, 0.45, 0.6],
  speaking: [0, 0.22, 0.09, 0.31, 0.15],
  waiting: [0, 0.12, 0.24, 0.36, 0.48],
}
const SPEAK_DURATION = [0.7, 0.62, 0.78, 0.66, 0.74]
// Under reduced motion the bars stand still, at a voice's shape while listening or speaking.
const REST = ["h-5", "h-10", "h-14", "h-8", "h-5"]
const STILL = ["motion-reduce:h-5", "motion-reduce:h-10", "motion-reduce:h-14", "motion-reduce:h-8", "motion-reduce:h-5"]

export function LivePage() {
  const [state, setState] = useState<State>("live")
  const [view, setView] = useState("voice")
  const [muted, setMuted] = useState(false)
  const [hifi, setHifi] = useState(false)
  const [secs, setSecs] = useState(47)
  const [asks, setAsks] = useState(liveAsks)
  const [at, setAt] = useState(0)
  const [ended, setEnded] = useState<number | null>(null)
  const [demo, setDemo] = useState<{ turn: number; phase: Phase; n: number }>({ turn: 0, phase: "listening", n: 0 })
  const turn = TURNS[demo.turn]
  const you = useMemo(() => pieces(turn.you), [turn])
  const said = useMemo(() => pieces(turn.said), [turn])
  const muteRef = useRef<HTMLButtonElement>(null)
  const startRef = useRef<HTMLButtonElement>(null)
  const moved = useRef(false)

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

  // One step of the demo at a time. Listening waits while you're muted (it can't hear you);
  // a turn rests a moment after Stevin finishes before the next one begins; on the turn where
  // it asks first, it waits for your answer instead.
  useEffect(() => {
    if (state !== "live") return
    const { phase, n } = demo
    if (phase === "waiting") return
    let next: typeof demo, wait: number
    if (phase === "listening") {
      if (muted) return
      if (n < you.length) { next = { ...demo, n: n + 1 }; wait = 110 }
      else { next = { ...demo, phase: "thinking", n: 0 }; wait = 500 }
    } else if (phase === "thinking") {
      next = { ...demo, phase: "speaking", n: 0 }; wait = turn.work ? 1800 : 700
    } else if (n < said.length) { next = { ...demo, n: n + 1 }; wait = 80 }
    else if (demo.turn === ASK_TURN && asks.length > 0) { next = { ...demo, phase: "waiting", n: 0 }; wait = 900 }
    else { next = { turn: (demo.turn + 1) % TURNS.length, phase: "listening", n: 0 }; wait = 2400 }
    const t = setTimeout(() => setDemo(next), wait)
    return () => clearTimeout(t)
  }, [state, muted, demo, you, said, turn, asks.length])

  // Keyboard users keep their place: starting moves focus to mute, ending back to start.
  useEffect(() => {
    if (!moved.current) return
    if (state === "live") muteRef.current?.focus()
    if (state === "idle") startRef.current?.focus()
  }, [state])

  const start = () => {
    moved.current = true
    setState("connecting")
    setTimeout(() => { setSecs(0); setAsks(liveAsks); setAt(0); setDemo({ turn: 0, phase: "listening", n: 0 }); setState("live") }, 1200)
  }
  const end = () => { moved.current = true; setEnded(secs); setState("idle") }
  const answer = (ok: boolean) => {
    toast(ok ? tr("已确认，正在执行") : tr("已放弃，什么都没做"), { description: asks[at].title })
    const next = asks.filter((_, i) => i !== at)
    setAsks(next)
    setAt((a) => Math.min(a, Math.max(0, next.length - 1)))
    // Once nothing is left to approve, the conversation picks up again.
    if (next.length === 0) setDemo((d) => ({ turn: (d.turn + 1) % TURNS.length, phase: "listening", n: 0 }))
  }
  const clock = mmss(secs)
  const live = state === "live"
  const { phase } = demo
  const heard = phase === "listening" ? demo.n : you.length
  // At rest (ready, or after a call) the bars keep a voice's shape at full strength and breathe
  // slowly; they go faint only while muted, or while connecting.
  const waiting = live && phase === "waiting" && asks.length > 0
  const resting = state === "idle" || waiting
  const still = !live || (muted && phase === "listening")
  const label = live ? (muted && phase === "listening" ? tr("已静音") : PHASE_LABEL[phase]) : state === "connecting" ? tr("连接中") : tr("准备好")
  // Who the transcript line belongs to: you while it listens (and while it thinks, if it
  // started nothing), the work while it runs, Stevin while it speaks.
  const speaker = phase === "speaking" || phase === "waiting" ? "stevin" : phase === "thinking" && turn.work ? "work" : "you"

  // The record so far. Not live: the last call in full. Live: every turn before this one,
  // then this turn as far as it has got (your words while it listens, the work once it
  // thinks, its answer as it speaks).
  type Shown = (typeof LINES)[number] & { parts?: string[]; n?: number; step?: Step }
  const lines: Shown[] = !live ? LINES : [
    ...LINES.filter((l) => l.turn < demo.turn),
    ...LINES.filter((l) => l.turn === demo.turn).flatMap((l): Shown[] => {
      if (l.who === "you") return heard > 0 ? [{ ...l, parts: you, n: heard }] : []
      if (phase === "listening") return []
      if (l.who === "work") return [{ ...l, step: phase === "thinking" ? "running" : waiting ? "waiting" : "done" }]
      if (phase === "thinking") return []
      return [{ ...l, parts: said, n: phase === "waiting" ? said.length : demo.n }]
    }),
  ]
  // The record scrolls inside itself. At the bottom it keeps to the newest line as the record
  // grows; scroll up to read and it stays where you are, with 最新 to jump back down.
  const record = useRef<HTMLDivElement>(null)
  const stick = useRef(true)
  const [away, setAway] = useState(false)
  const viewport = () => record.current?.querySelector<HTMLElement>("[data-slot=scroll-area-viewport]") ?? null
  const toLatest = (smooth = false) => {
    const v = viewport()
    if (v) v.scrollTo({ top: v.scrollHeight, behavior: smooth ? "smooth" : "auto" })
    stick.current = true
    setAway(false)
  }
  useEffect(() => {
    const v = view === "transcript" ? record.current?.querySelector<HTMLElement>("[data-slot=scroll-area-viewport]") : null
    if (!v) return
    const on = () => {
      stick.current = v.scrollHeight - v.scrollTop - v.clientHeight < 24
      setAway(!stick.current)
    }
    v.addEventListener("scroll", on, { passive: true })
    return () => v.removeEventListener("scroll", on)
  }, [view])
  const grown = lines.length * 1000 + (live ? demo.n : 0)
  useEffect(() => {
    if (view !== "transcript" || !stick.current) return
    const v = record.current?.querySelector<HTMLElement>("[data-slot=scroll-area-viewport]")
    if (v) v.scrollTop = v.scrollHeight
  }, [grown, view])

  // What Stevin wants your go-ahead on, in the call itself: when it has asked, this sits under
  // the transcript, which keeps its question in view (shadcn's Item, muted). The action and its tool, what exactly will
  // happen, then 放弃 / 确认 side by side and a reminder that saying 好 or 不 works too. More
  // than one waiting: the queue's 1/3 at the top right. The next fades in after you answer;
  // when none are left the conversation carries on.
  const ask = asks[at]
  // What Stevin wants your go-ahead on (shadcn's Item, muted), the same card in both views at
  // the column's full width: the action with its tool, and the queue's 1/3 at the right; what
  // exactly will happen, in full (it is what you are approving); 放弃 / 确认 side by side; and a reminder that
  // saying 好 or 不 works too. Something that deletes gets a red 确认删除. The next fades in
  // after you answer; when none are left the conversation carries on.
  const danger = /\.delete$/.test(ask?.tool ?? "")
  const askPanel = waiting && (
    <Item key={ask.title} variant="muted" role="group" aria-label={tr("等你确认")}
      className="w-full shrink-0 gap-2.5 rounded-2xl p-3.5 text-left duration-300 animate-in fade-in zoom-in-95">
      <ItemContent className="min-w-0 gap-1">
        <ItemTitle className="w-full">
          <span className="truncate">{ask.title}</span>
          <Badge variant="outline" className="hidden max-w-full shrink truncate bg-background font-mono font-normal sm:inline-flex">{ask.tool}</Badge>
        </ItemTitle>
        <ItemDescription className="line-clamp-none">{ask.detail}</ItemDescription>
      </ItemContent>
      {asks.length > 1 && (
        <ItemActions className="gap-0.5 self-start">
          <Button variant="ghost" size="icon-xs" disabled={at === 0} onClick={() => setAt(at - 1)} aria-label={tr("上一个")}><ChevronLeft /></Button>
          <span className="text-xs text-muted-foreground tabular-nums">{at + 1}/{asks.length}</span>
          <Button variant="ghost" size="icon-xs" disabled={at === asks.length - 1} onClick={() => setAt(at + 1)} aria-label={tr("下一个")}><ChevronRight /></Button>
        </ItemActions>
      )}
      <ItemFooter className="flex-col gap-2">
        <div className="grid w-full grid-cols-2 gap-2">
          <Button variant="outline" className="bg-background" onClick={() => answer(false)}>{tr("放弃")}</Button>
          <Button variant={danger ? "destructive" : "default"} onClick={() => answer(true)}>{danger ? tr("确认删除") : tr("确认")}</Button>
        </div>
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Mic className="size-3.5" aria-hidden="true" />{tr("也可以直接说「好」或「不」")}</p>
      </ItemFooter>
      <p className="sr-only" aria-live="polite">{tr("等你确认")}：{ask.title}</p>
    </Item>
  )

  // The call controls, one pill: 开始对话 at rest; once live, mute, the running clock and
  // end. The two faces crossfade with a small scale.
  const controls = state === "live" ? (
    <ButtonGroup key="live" aria-label={tr("通话")} className="duration-200 animate-in fade-in zoom-in-95">
      <Tooltip>
        <TooltipTrigger asChild>
          <Toggle ref={muteRef} variant="outline" size="lg" pressed={muted} onPressedChange={setMuted} aria-label={muted ? tr("取消静音") : tr("静音")} className="bg-popover">
            {muted ? <MicOff /> : <Mic />}
          </Toggle>
        </TooltipTrigger>
        <TooltipContent className="flex items-center gap-2">{muted ? tr("取消静音") : tr("静音")} <Kbd>M</Kbd></TooltipContent>
      </Tooltip>
      <ButtonGroupText role="timer" aria-label={tr("已进行 {0} 分 {1} 秒", [Math.floor(secs / 60), secs % 60])} className="w-14 justify-center bg-popover font-normal text-muted-foreground tabular-nums">{clock}</ButtonGroupText>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="outline" size="icon-lg" className="bg-popover text-destructive hover:text-destructive" aria-label={tr("结束")} onClick={end}><PhoneOff /></Button>
        </TooltipTrigger>
        <TooltipContent>{tr("结束对话")}</TooltipContent>
      </Tooltip>
    </ButtonGroup>
  ) : (
    <Button key="rest" ref={startRef} variant="outline" size="lg" className="bg-popover px-4 duration-200 animate-in fade-in zoom-in-95" disabled={state === "connecting"} onClick={start}>
      {/* Without data-icon, whose shorter padding on the icon's side pushes it off centre. */}
      {state === "connecting" ? <Spinner /> : <Mic />}
      {state === "connecting" ? tr("连接中") : tr("开始对话")}
    </Button>
  )

  return (
    // One column in the middle of the page, like a voice mode, with no box around it; what
    // waits on your approval shows in the conversation's flow. The page never scrolls: it is exactly the space under the top
    // bar (the shell's 56 bar and its 1px line, 16 above, 16 below), and when that is short the voice's
    // area gives way first (128 down to 64, the bars' tallest), then the transcript view's record.
    <div className={cn("mx-auto -mb-14 flex h-[calc(100svh-5.5rem-1px)] w-full max-w-[42rem] flex-col justify-center gap-3 overflow-hidden",
      // Dead centre reads low, so the voice sits a little above it (space below, up to 96).
      view === "voice" && "pb-[min(12svh,6rem)]")}>
    <div className={cn("flex min-h-0 w-full flex-col", view === "transcript" && "flex-1")}>
      {/* The session's state and the view switch live in the top bar: 进行中 after the page
          title, 语音 / 文字记录 and ⋯ at the right end. The clock is in the call controls. */}
      <TopBar slot="title">
        {state === "live" && <Badge variant="ghost" className="px-1 text-sm text-foreground hover:bg-transparent"><Circle className="fill-violet text-violet motion-safe:animate-pulse" />{tr("进行中")}</Badge>}
        {state === "connecting" && <Badge variant="ghost" className="px-1 text-sm text-foreground hover:bg-transparent"><Spinner />{tr("连接中")}</Badge>}
      </TopBar>
      <TopBar slot="actions">
        <Tabs value={view} onValueChange={(v) => { setView(v); stick.current = true; setAway(false) }}>
          <TabsList>
            {/* On a phone the two views are their icons (the bar holds the title and state too). */}
            <TabsTrigger value="voice" aria-label={tr("语音")}><AudioLines /><span className="hidden sm:inline">{tr("语音")}</span></TabsTrigger>
            <TabsTrigger value="transcript" aria-label={tr("文字记录")}><BookOpen /><span className="hidden sm:inline">{tr("文字记录")}</span></TabsTrigger>
          </TabsList>
        </Tabs>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={tr("更多")}><Ellipsis /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            <DropdownMenuCheckboxItem checked={hifi} onCheckedChange={setHifi}><Headphones />{tr("高保真音频")}</DropdownMenuCheckboxItem>
            <DropdownMenuSeparator />
            <DropdownMenuLabel>{tr("电话接入")}</DropdownMenuLabel>
            <DropdownMenuItem><Phone />+86 400 820 1688</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </TopBar>

      <div className="flex min-h-0 flex-1 flex-col">
        {view === "voice" ? (
          // A voice mode in one centred column: what Stevin is doing at the top, the voice
          // filling the middle, one line of transcript under it, the call controls right below,
          // and a line of small print under 开始对话.
          <div className="flex min-h-0 flex-col items-center pt-1 pb-1 text-center">
            <p className="flex shrink-0 items-center gap-2 text-sm text-muted-foreground" aria-hidden="true">
              {label}
            </p>

            {/* The voice: five plain bars that say what Stevin is doing — a voice's bounce while it
                listens, a low wave walking across while it works, taller and quicker while it
                speaks; still and faint when muted (listening) or not live. Motion is off for
                anyone who asked their system for less: the bars then hold one shape per state. */}
            <div className="flex h-32 min-h-16 shrink items-center justify-center">
              <div role="img" aria-label={label} className="flex h-16 items-center gap-2">
                {[0, 1, 2, 3, 4].map((i) => (
                  <span key={i} className={cn("h-3 w-2.5 rounded-full bg-foreground transition-opacity",
                    resting ? cn("motion-safe:animate-voice-breathe", REST[i])
                      : still ? "opacity-30"
                      : phase === "listening" ? cn("motion-safe:animate-voice-bar", STILL[i])
                      : phase === "thinking" ? "motion-safe:animate-voice-think"
                      : cn("motion-safe:animate-voice-speak", STILL[i]))}
                    style={resting ? { animationDelay: `${i * 0.12}s` } : still ? undefined : { animationDelay: `${DELAY[phase][i]}s`, animationDuration: phase === "speaking" ? `${SPEAK_DURATION[i]}s` : undefined }} />
                ))}
              </div>
            </div>

            {/* One line of transcript, whoever is talking: you in the secondary colour, the work
                Stevin started as a chip, its answer in the foreground. It holds two lines, the
                newest at the bottom, the top fading out; a new speaker crossfades in. At rest it
                says how long the last call ran. */}
            <div className="flex h-14 w-full max-w-[36rem] shrink-0 flex-col items-center justify-end overflow-hidden mask-t-from-75%">
              {live ? (
                <div key={`${demo.turn}-${speaker}`} className="max-w-full duration-300 animate-in fade-in">
                  {speaker === "you" && <p className="text-base leading-7 text-muted-foreground"><Words parts={you} n={heard} /></p>}
                  {speaker === "work" && <WorkStep text={turn.work ?? ""} step="running" compact />}
                  {speaker === "stevin" && <p className="text-base leading-7"><Words parts={said} n={phase === "waiting" ? said.length : demo.n} /></p>}
                </div>
              ) : (
                <p key={state} className="text-base leading-7 text-muted-foreground duration-300 animate-in fade-in">
                  {state === "connecting" ? tr("正在接通…") : ended !== null ? tr("通话已结束，用时 {0}。", [mmss(ended)]) : tr("直接跟 Stevin 说要做什么。")}
                </p>
              )}
              <p className="sr-only" aria-live="polite">{live && phase === "speaking" && demo.n >= said.length ? `Stevin：${turn.said}` : ""}</p>
            </div>
            {/* While it waits on you, its question stays readable above what it wants to do. */}
            {waiting && <div className="mt-3 w-full shrink-0">{askPanel}</div>}

            <div className="mt-3 shrink-0">{controls}</div>
            {/* Small print under 开始对话 only; while live the pill is the last thing in the card. */}
            <p className={cn("mt-3 shrink-0 text-xs text-muted-foreground", live && "hidden")}>{tr("开始后会使用你的麦克风，你允许了才会开启。")}</p>
          </div>
        ) : (
          // The record, following the call: what has been said so far, the line being spoken
          // coming in at the bottom. You on the right in a soft bubble, Stevin on the left as
          // plain text, what it started as a chip between them (spinning while it runs). It
          // fills the space above the call controls, scrolls inside itself (the page doesn't),
          // keeps to the newest line, and fades out at the top.
          <div className="flex min-h-0 flex-1 flex-col items-center gap-3">
            <div className="relative flex min-h-0 w-full flex-1 flex-col">
            {/* The scrollbar floats, so the lines keep a 16 gutter on the right for it. Scrolled
                up, the record's foot fades and 回到最新 sits there in the middle, above the
                call controls. */}
            <ScrollArea ref={record} className={cn("min-h-0 w-full flex-1 mask-t-from-92%", away && "mask-b-from-85%")}>
              <MessageGroup className="gap-5 pt-6 pr-4 pb-2">
                {lines.map((l, i) =>
                  l.who === "work" ? (
                    <WorkStep key={i} text={l.text} step={l.step ?? "done"} />
                  ) : (
                    <Message key={i} align={l.who === "you" ? "end" : "start"}>
                      <MessageContent className="gap-1">
                        <MessageHeader className="px-0 font-normal group-data-[align=end]/message:self-end">{l.who === "you" ? tr("你") : "Stevin"} · {l.at}</MessageHeader>
                        {l.who === "you"
                          ? (
                            <Item variant="muted" size="sm" className="ml-auto w-fit max-w-[85%] rounded-2xl px-3.5 py-2">
                              <ItemContent><ItemTitle className="line-clamp-none font-normal leading-6">{l.parts ? <Words parts={l.parts} n={l.n ?? 0} /> : l.text}</ItemTitle></ItemContent>
                            </Item>
                          )
                          : <p className="max-w-[92%] leading-6">{l.parts ? <Words parts={l.parts} n={l.n ?? 0} /> : l.text}</p>}
                      </MessageContent>
                    </Message>
                  ),
                )}
              </MessageGroup>
            </ScrollArea>
            {away && (
              // It floats over the record, so it is the solid default button (opaque on hover).
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button size="icon" className="absolute bottom-1 left-1/2 -translate-x-1/2 rounded-full shadow-sm duration-200 animate-in fade-in" aria-label={tr("回到最新")} onClick={() => toLatest(true)}>
                    <ArrowDown />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{tr("回到最新")}</TooltipContent>
              </Tooltip>
            )}
            </div>
            {waiting && askPanel}
            {/* The call controls. */}
            <div className="flex w-full shrink-0 justify-center pb-1">
              {controls}
            </div>
          </div>
        )}
      </div>
    </div>

    </div>
  )
}
