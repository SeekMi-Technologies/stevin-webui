import { PageEmpty } from "@/components/page-table"
// Live (实时对话) on core: a real voice session (lib/live-call.ts) in the demo page's shape —
// the voice in the middle with the latest line under it and the call pill below, or the whole
// record; what Stevin started shows as work items, and one waiting on you can be answered here
// as well as by voice. GET /api/live/config names the assistant and the phone line.
import * as React from "react"
import { useQuery } from "@tanstack/react-query"
import { ArrowDown, AudioLines, Mic, BookOpen, Check, Circle, Headphones, Phone, TriangleAlert, X } from "lucide-react"

import { HeadMore } from "@/components/detail"
import { LiveVoicesDialog } from "@/components/live-voices"
import { VoiceLens } from "@/components/voice-lens"
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { CallControls } from "@/components/call-controls"
import { useDraftGuard } from "@/components/draft-guard"
import { CALL_LEAVE } from "@/lib/live-text"
import { DropdownMenuCheckboxItem, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator } from "@/components/ui/dropdown-menu"
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Spinner } from "@/components/ui/spinner"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { tr } from "@/i18n"
import { api } from "@/lib/api"
import { useLiveCall, type CallError, type Job } from "@/lib/live-call"

// A past call as core serves it (console/routers/live.py): one row in the list, the
// read-back timeline when one is opened. Both are the operator's own calls only.
type CallRow = { call_sid: string; started_at: string; duration_s: number | null; end_reason: string; turns: number | null; first_words: string }
type CallItem = { at: string; who: "you" | "stevin" | "job"; text?: string; job?: { id: string; title: string; state: string; result: string; request?: string } }
type CallDetail = { call_sid: string; items: CallItem[]; duration_s: number | null; end_reason: string; turns: number | null }
import { brand, cn } from "@/lib/utils"

type LiveConfig = { assistant_name: string; live_ready: boolean; caller_display_name: string; voices_limit?: number; phone_line?: string; phone_display?: string; phone_bound?: string | null }
const HIFI_KEY = "stevin-live-hifi"
const ERROR_TEXT: Record<CallError, string> = {
  unavailable: tr("实时对话暂时不可用，请稍后再试。"),
  refused: tr("这次没能接通，请再试一次。"),
  network: tr("网络连接失败，检查网络后重试。"),
  mic: tr("没能打开麦克风。在地址栏的网站设置里把麦克风改为「允许」，然后重试。"),
  dropped: tr("连接断了。网络恢复后再开始一次。"),
}
const STATE_LABEL: Record<string, string> = { running: tr("进行中"), confirm: tr("等你确认"), approval: tr("等待审批"), queued: tr("转飞书"), done: tr("已完成"), failed: tr("失败"), late: tr("通话后继续"), cancelled: tr("已放弃") }
// The state's dot: green while it listens, solid while it speaks, amber while it waits on you.
const DOT: Record<string, string> = { ready: "bg-muted-foreground/40", waiting: "bg-warning", muted: "bg-muted-foreground/40" }
const mmss = (secs: number) => `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`

function WorkItem({ job, onDecide, compact }: { job: Job; onDecide: (job: Job, choice: "send" | "drop" | "approved" | "rejected" | "cancel") => void; compact?: boolean }) {
  const waiting = job.state === "confirm" || (job.state === "approval" && !!job.approval_id)
  const running = job.state === "running"
  const icon = running ? <Spinner /> : waiting ? <Circle className="size-2.5! fill-chart-3 text-chart-3" /> : job.state === "failed" ? <X className="text-destructive" /> : job.state === "cancelled" ? <X className="text-muted-foreground" /> : <Check className="text-chart-2" />
  const last = job.steps[job.steps.length - 1]
  const step = last?.text && last.text !== "…" ? last.text : ""
  const title = job.title || job.request
  const error = job.error && (waiting || running) ? job.error : ""
  const decide = waiting && <>
    <Button size="sm" variant="outline" disabled={!!job.deciding} onClick={() => onDecide(job, job.state === "approval" ? "rejected" : "drop")}>{job.state === "approval" ? tr("拒绝") : tr("放弃")}</Button>
    <Button size="sm" disabled={!!job.deciding} onClick={() => onDecide(job, job.state === "approval" ? "approved" : "send")}>{job.deciding === "yes" ? <Spinner /> : null}{job.state === "approval" ? tr("批准") : tr("确认")}</Button>
  </>
  // In a call the talk leads: work under way is one line of text, and only what waits on you is a card.
  if (compact) return waiting ? (
    <div className="flex w-full flex-col gap-1 rounded-xl border bg-card py-2 pl-4 pr-2.5 text-left">
      <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1.5"><span className="min-w-40 flex-1 text-sm">{title}</span><span className="flex shrink-0 gap-1.5">{decide}</span></div>
      {error && <span className="text-xs text-destructive">{error}</span>}
    </div>
  ) : (
    <div className="flex max-w-full flex-col items-center gap-0.5">
      <div className="flex max-w-full items-center gap-2 text-sm text-muted-foreground">
        <Spinner className="size-3.5 shrink-0" />
        <span className="truncate"><span className="text-foreground">{title}</span>{step && <> · {step}</>}</span>
        {job.mode === "client" && <Button size="sm" variant="ghost" className="shrink-0" disabled={!!job.deciding} onClick={() => onDecide(job, "cancel")}>{tr("取消")}</Button>}
      </div>
      {error && <span className="text-xs text-destructive">{error}</span>}
    </div>
  )
  return (
    <Item variant="outline" size="xs" className="flex-col items-stretch gap-1 rounded-xl px-3 py-2 text-left">
      <div className="flex min-h-8 flex-wrap items-center gap-x-2 gap-y-1.5">
        <ItemMedia variant="icon" className="size-5 self-center">{icon}</ItemMedia>
        <ItemContent className="min-w-0 gap-0"><ItemTitle className="w-full font-normal">{title}</ItemTitle>{running && <ItemDescription className="truncate text-xs">{step || tr("正在处理…")}</ItemDescription>}</ItemContent>
        <ItemActions className="ml-auto shrink-0 gap-2 text-xs text-muted-foreground">
          {running && job.mode === "client" ? <Button size="sm" variant="ghost" disabled={!!job.deciding} onClick={() => onDecide(job, "cancel")}>{tr("取消")}</Button> : waiting ? decide : running ? null : STATE_LABEL[job.state] ?? job.state}
        </ItemActions>
      </div>
      {error && <span className="pl-7 text-xs text-destructive">{error}</span>}
      {/* The whole answer: what was said aloud may have been cut short. */}
      {!running && !waiting && job.result?.trim() && (
        <details className="pl-7 text-xs text-muted-foreground">
          <summary className="cursor-pointer select-none">{tr("完整回答")}</summary>
          <p className="mt-1 whitespace-pre-wrap break-words text-foreground">{job.result}</p>
        </details>
      )}
    </Item>
  )
}

function CallHistory({ name }: { name: string }) {
  const [open, setOpen] = React.useState<string | null>(null)
  const calls = useQuery({ queryKey: ["live", "calls"], queryFn: () => api<{ calls: CallRow[] }>("/api/live/calls"), staleTime: 30_000 })
  const detail = useQuery({
    queryKey: ["live", "calls", open],
    queryFn: () => api<CallDetail>(`/api/live/calls/${open}`),
    enabled: open !== null,
  })
  if (!calls.data?.calls.length) return null
  const fmt = new Intl.DateTimeFormat(undefined, { month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" })
  if (open !== null) return (
    <div className="flex w-full max-w-[34rem] flex-col gap-2 text-left">
      <div className="flex items-center gap-2">
        <Button size="sm" variant="ghost" onClick={() => setOpen(null)}>{tr("返回")}</Button>
        {detail.data?.duration_s != null && <span className="text-xs text-muted-foreground">{tr("用时 {0}", [mmss(Math.round(detail.data.duration_s))])}</span>}
      </div>
      <ScrollArea className="max-h-[50vh]">
        <div className="flex flex-col gap-3 pr-3">
          {(detail.data?.items ?? []).map((item, i) => item.who === "job" ? (
            <div key={i} className="flex items-center gap-2 rounded-xl border px-3 py-2 text-sm">
              {item.job!.state === "done" ? <Check className="size-3.5 shrink-0 text-chart-2" /> : item.job!.state === "cancelled" || item.job!.state === "failed" ? <X className="size-3.5 shrink-0 text-muted-foreground" /> : <Circle className="size-2.5 shrink-0 fill-chart-3 text-chart-3" />}
              <span className="min-w-0 flex-1 truncate">{item.job!.title || item.job!.request}</span>
              {item.job!.result && (
                <details className="shrink-0 text-xs text-muted-foreground">
                  <summary className="cursor-pointer select-none">{tr("完整回答")}</summary>
                  <p className="mt-1 max-w-[28rem] whitespace-pre-wrap break-words text-foreground">{item.job!.result}</p>
                </details>
              )}
            </div>
          ) : (
            <div key={i} className={cn("flex flex-col gap-0.5", item.who === "you" && "items-end")}>
              <span className="text-xs text-muted-foreground">{item.who === "you" ? tr("你") : name}</span>
              <p className={cn("max-w-[85%] text-sm leading-6", item.who === "you" && "rounded-2xl bg-muted px-3.5 py-2")}>{item.text}</p>
            </div>
          ))}
          {detail.isLoading && <Spinner className="self-center" />}
        </div>
      </ScrollArea>
    </div>
  )
  return (
    <div className="flex w-full max-w-[34rem] flex-col gap-1 text-left">
      <span className="text-xs text-muted-foreground">{tr("最近的通话")}</span>
      {calls.data.calls.map((c) => (
        <button key={c.call_sid} type="button" onClick={() => setOpen(c.call_sid)}
          className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-muted">
          <span className="shrink-0 text-xs text-muted-foreground">{fmt.format(new Date(c.started_at))}</span>
          <span className="min-w-0 flex-1 truncate">{c.first_words || tr("（没有说话）")}</span>
          {c.duration_s != null && <span className="shrink-0 text-xs text-muted-foreground">{mmss(Math.round(c.duration_s))}</span>}
        </button>
      ))}
    </div>
  )
}

export function LiveCallPage() {
  const config = useQuery({ queryKey: ["live", "config"], queryFn: () => api<LiveConfig>("/api/live/config"), staleTime: 300_000 })
  const [hifi, setHifiState] = React.useState(() => { try { return localStorage.getItem(HIFI_KEY) === "1" } catch { return false } })
  const setHifi = (on: boolean) => { setHifiState(on); try { localStorage.setItem(HIFI_KEY, on ? "1" : "0") } catch { /* private window */ } }
  const call = useLiveCall({ hifi })
  const [view, setView] = React.useState("voice")
  const [voicesOpen, setVoicesOpen] = React.useState(false)
  const [secs, setSecs] = React.useState(0)
  const [ended, setEnded] = React.useState<number | null>(null)
  const name = brand(config.data?.assistant_name || "Stevin")
  const live = call.state === "live"
  const talked = React.useRef(0)
  React.useEffect(() => {
    if (!live || !call.startedAt) return
    const at = call.startedAt
    const t = setInterval(() => setSecs(Math.floor((Date.now() - at) / 1000)), 1000)
    // The moment the call stops being live, rounded as the call history rounds it.
    return () => { clearInterval(t); talked.current = Math.round((Date.now() - at) / 1000) }
  }, [live, call.startedAt])
  const wasLive = React.useRef(false)
  React.useEffect(() => {
    if (live) wasLive.current = true
    else if (call.state === "idle" && wasLive.current) { wasLive.current = false; setEnded(talked.current) }
  }, [live, call.state])
  React.useEffect(() => {
    const on = () => call.setMuted(!call.muted)
    window.addEventListener("hl:mute", on)
    return () => window.removeEventListener("hl:mute", on)
  }, [call])

  useDraftGuard(call.state !== "idle", CALL_LEAVE)
  // A failed start hands the focus back to 开始通话, where the keyboard and a screen reader were.
  const startButton = React.useRef<HTMLButtonElement>(null)
  const begin = () => { setSecs(0); setEnded(null); void call.start() }
  React.useEffect(() => { if (call.error && call.state === "idle") startButton.current?.focus() }, [call.error, call.state])

  const waiting = call.jobs.filter((j) => j.state === "confirm" || (j.state === "approval" && !!j.approval_id))
  const running = call.jobs.filter((j) => j.state === "running")
  // The model hears and speaks at once (full duplex), so a call has no "listening" or "speaking"
  // turn to show: only what stands apart from the talk itself — a decision it waits on, work running.
  const phase = waiting.length ? "waiting" : running.length ? "thinking" : "open"
  const label = call.state === "connecting" ? tr("正在接通…") : call.state === "ending" ? tr("正在结束…") : live && call.unstable ? tr("网络不稳，正在重连…") : !live ? tr("就绪") : call.muted && phase === "open" ? tr("已静音") : { waiting: tr("等你确认"), thinking: tr("处理中"), open: tr("通话中") }[phase]
  // The line being said now: the one that changed last, not the one that began last — your
  // words keep arriving on a line that began before Stevin's reply did.
  const last = call.lines.reduce<typeof call.lines[number] | undefined>((a, l) => !a || (l.seen ?? l.at) >= (a.seen ?? a.at) ? l : a, undefined)
  const inCall = live || call.state === "ending"
  const lens = call.state === "idle" ? "ready" : call.state === "connecting" ? "connecting" : call.muted && phase === "open" ? "muted" : phase === "open" ? "listening" : phase
  const stated = !(live && phase === "open" && !call.muted)
  const shownJobs = [...waiting, ...running].slice(0, 3)

  // The record: lines and work items in the order they began.
  const record = [...call.lines.map((l) => ({ at: l.at, line: l, job: undefined })), ...call.jobs.map((j) => ({ at: j.at, job: j, line: undefined }))].sort((a, b) => a.at - b.at)
  const scroller = React.useRef<HTMLDivElement>(null)
  // The record follows the newest line while you are at its end; scrolled up to read, it stays
  // where you put it, with 回到最新 to come back down.
  const stick = React.useRef(true)
  const [away, setAway] = React.useState(false)
  const viewport = () => scroller.current?.querySelector<HTMLElement>("[data-slot=scroll-area-viewport]") ?? null
  const toLatest = () => {
    const v = viewport()
    if (v) v.scrollTo({ top: v.scrollHeight, behavior: "smooth" })
    stick.current = true
    setAway(false)
  }
  React.useEffect(() => {
    const v = viewport()
    stick.current = true
    if (!v) return
    const on = () => {
      stick.current = v.scrollHeight - v.scrollTop - v.clientHeight < 24
      setAway(!stick.current)
    }
    v.addEventListener("scroll", on, { passive: true })
    return () => v.removeEventListener("scroll", on)
  }, [view, inCall])
  React.useEffect(() => {
    const v = viewport()
    if (v && stick.current) v.scrollTop = v.scrollHeight
  }, [call.lines, call.jobs, view])

  if (config.data && !config.data.live_ready) return (
    <Alert><Mic /><AlertTitle>{tr("实时对话还没准备好")}</AlertTitle><AlertDescription>{tr("这个工作区的语音服务还没配置好。请联系管理员。")}</AlertDescription></Alert>
  )
  const controls = live || call.state === "ending" ? (
    <CallControls
      muted={call.muted}
      onMuted={call.setMuted}
      clock={mmss(secs)}
      onEnd={call.stop}
      ending={call.state === "ending"}
      className="duration-200 animate-in fade-in zoom-in-95"
    />
  ) : (
    <Button ref={startButton} size="lg" className="px-4 max-sm:h-12" disabled={call.state === "connecting"} onClick={begin}>
      {call.state === "connecting" ? <Spinner /> : <Mic />}{call.state === "connecting" ? tr("正在接通…") : tr("开始通话")}
    </Button>
  )
  const errorNote = call.error && (
    <Alert variant="destructive" className="border-destructive/30 bg-destructive/5 px-3 py-2.5 has-data-[slot=alert-action]:pr-24 dark:bg-destructive/10">
      <TriangleAlert />
      <AlertDescription>{ERROR_TEXT[call.error]}</AlertDescription>
      <AlertAction><Button variant="outline" size="sm" onClick={begin}>{tr("重试")}</Button></AlertAction>
    </Alert>
  )
  return (
    <div className={cn("-mb-14 flex h-[calc(100svh-75px-1px)] flex-col gap-3", view === "transcript" && "gap-4")}>
      <div className="flex shrink-0 items-center gap-2">
        <Tabs value={view} onValueChange={(v) => { setView(v); setAway(false) }}>
          <TabsList className="max-sm:group-data-horizontal/tabs:h-10">
            <TabsTrigger value="voice" aria-label={tr("语音")} aria-controls={undefined}><Mic />{tr("语音")}</TabsTrigger>
            <TabsTrigger value="transcript" aria-label={tr("逐字稿")} aria-controls={undefined}><BookOpen />{tr("逐字稿")}</TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="ml-auto">
          <HeadMore>
            <DropdownMenuCheckboxItem checked={hifi} disabled={live} onCheckedChange={setHifi}><Headphones />{tr("高保真音频")}</DropdownMenuCheckboxItem>
            {/* Only where core has personal voices (an older core sends no limit). */}
            {!!config.data?.voices_limit && <DropdownMenuItem onSelect={() => setVoicesOpen(true)}><AudioLines />{tr("我的音色")}</DropdownMenuItem>}
            {config.data?.phone_display && <>
              <DropdownMenuSeparator />
              <DropdownMenuLabel>{tr("电话接入")}</DropdownMenuLabel>
              <DropdownMenuItem asChild><a href={`tel:${config.data.phone_line}`}><Phone />{config.data.phone_display}</a></DropdownMenuItem>
            </>}
          </HeadMore>
        </div>
      </div>
      <div className={cn("mx-auto flex min-h-0 w-full max-w-[42rem] flex-1 flex-col justify-center gap-3 overflow-hidden", view === "voice" && !inCall && "pb-[min(12svh,6rem)]")}>
        {view === "voice" ? (
          <div className="flex min-h-0 flex-1 flex-col items-center text-center">
            {/* The stage: the voice, what it is doing, the latest words, and what it is working on. */}
            <div className="flex min-h-0 w-full flex-1 flex-col items-center justify-center gap-5">
              <div className={cn("relative flex size-36 shrink-0 items-center justify-center",
                live && !stated && "motion-safe:animate-lens-listening")}>
                <VoiceLens label={label} state={lens} />
              </div>
              {/* Kept in place and empty while the call is simply open, so nothing moves when a state comes. */}
              <span aria-hidden="true" className={cn("inline-flex h-6 items-center gap-1.5 rounded-full border bg-background px-2.5 text-xs font-medium text-muted-foreground", !stated && "invisible")}>
                {lens === "connecting" || lens === "thinking" ? <Spinner className="size-3" /> : <span className={cn("size-1.5 rounded-full", DOT[lens])} />}{label}
              </span>
              <div className={cn("flex w-full max-w-[34rem] shrink-0 flex-col items-center gap-2", inCall && "min-h-[6.5rem]")}>
                {live && last ? (
                  <div key={last.key} aria-live="polite" className="flex max-w-full flex-col items-center gap-2 duration-300 animate-in fade-in">
                    {/* Whose words these are: a filled tag for the assistant, an outlined one and quieter words for you. */}
                    <span className={cn("rounded-full px-2 py-0.5 text-xs", last.who === "stevin" ? "bg-foreground text-background" : "border text-muted-foreground")}>{last.who === "you" ? tr("你") : last.who === "stevin" ? name : tr("系统")}</span>
                    {/* Two lines, anchored at the foot: a long line shows its newest words as they come. */}
                    <div className="flex max-h-16 w-full flex-col justify-end overflow-hidden">
                      <p className={cn("text-base leading-7", last.who !== "stevin" && "text-muted-foreground")}>{last.text}</p>
                    </div>
                  </div>
                ) : (
                  <p className="text-base leading-7 text-muted-foreground">{call.state === "connecting" ? tr("正在接通…") : ended !== null ? tr("通话已结束，用时 {0}。", [mmss(ended)]) : tr("直接跟 {0} 说要做什么。", [name])}</p>
                )}
              </div>
              {shownJobs.length > 0 && <div className="flex w-full max-w-[34rem] flex-col items-center gap-2">
                {shownJobs.map((j) => <WorkItem key={j.id} job={j} onDecide={call.decide} compact />)}
              </div>}
              {!inCall && <>
                {controls}
                {errorNote ? <div className="w-full max-w-[34rem]">{errorNote}</div> : <p className="text-xs text-muted-foreground">{tr("开始后会使用你的麦克风，你允许了才会开启。")}</p>}
                <CallHistory name={name} />
              </>}
            </div>
            {/* In a call the pill stays at the foot, where the record keeps it too. */}
            {inCall && <div className="flex w-full shrink-0 flex-col items-center gap-3 px-1 pb-1">{errorNote && <div className="w-full max-w-[34rem]">{errorNote}</div>}{controls}</div>}
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col items-center gap-3">
            {errorNote}
            <div className="relative flex min-h-0 w-full flex-1 flex-col">
            <ScrollArea ref={scroller} className={cn("min-h-0 w-full flex-1 mask-t-from-92%", away && "mask-b-from-85%")}>
              {/* With nothing said yet the controls belong to the empty state, not alone at the foot. */}
              {!record.length ? <PageEmpty description={tr("通话中说过的话会出现在这里。")}>{controls}</PageEmpty> : (
                <ItemGroup className="gap-5 pt-6 pr-4 pb-2">
                  {record.map((r) => r.job ? <WorkItem key={`j-${r.job.id}`} job={r.job} onDecide={call.decide} /> : r.line ? (
                    <Item key={r.line.key} size="sm" className="p-0">
                      <ItemContent className={cn("gap-1", r.line.who === "you" && "items-end")}>
                        <ItemDescription className="text-xs">{r.line.who === "you" ? tr("你") : r.line.who === "stevin" ? name : tr("系统")}</ItemDescription>
                        {r.line.who === "you"
                          ? <Item variant="muted" size="sm" className="ml-auto w-fit max-w-[85%] rounded-2xl px-3.5 py-2"><ItemContent><ItemTitle className="line-clamp-none font-normal leading-6">{r.line.text}</ItemTitle></ItemContent></Item>
                          : <p className={cn("max-w-[92%] text-sm leading-6", r.line.who === "note" && "text-muted-foreground")}>{r.line.text}</p>}
                      </ItemContent>
                    </Item>
                  ) : null)}
                </ItemGroup>
              )}
            </ScrollArea>
            {away && (
              // It floats over the record, so it is the solid default button (opaque on hover).
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button size="icon" className="absolute bottom-1 left-1/2 -translate-x-1/2 rounded-full shadow-sm duration-200 animate-in fade-in" aria-label={tr("回到最新")} onClick={toLatest}>
                    <ArrowDown />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{tr("回到最新")}</TooltipContent>
              </Tooltip>
            )}
            </div>
            {record.length > 0 && <div className="flex w-full shrink-0 justify-center px-1 pb-1">{controls}</div>}
          </div>
        )}
      </div>
      <LiveVoicesDialog open={voicesOpen} onOpenChange={setVoicesOpen} inCall={live} />
    </div>
  )
}
