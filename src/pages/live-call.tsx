// Live (实时对话) on core: a real voice session (lib/live-call.ts) in the demo page's shape —
// the voice in the middle with the latest line under it and the call pill below, or the whole
// record; what Stevin started shows as work items, and one waiting on you can be answered here
// as well as by voice. GET /api/live/config names the assistant and the phone line.
import { ListSearch } from "@/components/list-toolbar"
import { PageEmpty } from "@/components/list-states"
import * as React from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { AudioLines, FileText, Mic, Phone, SlidersHorizontal, TriangleAlert, X } from "lucide-react"
import { DetailTabs } from "@/components/detail"
import { LiveVoicesDialog } from "@/components/live-voices"
import { Markdown } from "@/components/markdown"
import { MenuSelect } from "@/components/menu-select"
import { SETTING_CONTROL, SETTING_ICON_BUTTON, SETTING_MENU, SETTING_ROWS, SettingRow } from "@/components/settings"
import { VoiceLens } from "@/components/voice-lens"
import { VoicePrompts } from "@/components/voice-prompts"
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Bubble, BubbleContent } from "@/components/ui/bubble"
import { Button } from "@/components/ui/button"
import { CallControls } from "@/components/call-controls"
import { useDraftGuard } from "@/components/draft-guard"
import { TopBar } from "@/components/top-bar"
import { CALL_LEAVE } from "@/lib/live-text"
import { Message, MessageContent } from "@/components/ui/message"
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@/components/ui/message-scroller"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { FieldGroup } from "@/components/ui/field"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { tr } from "@/i18n"
import { useLiveCall, type CallError } from "@/lib/live-call"
import { DEFAULT_MIC, micOptions, pickMic, saveMic, savedMic } from "@/lib/mic"
import { liveCallsQuery, liveConfigQuery } from "@/lib/page-queries"
import { navigate } from "@/lib/router"
import { useSession } from "@/session"
import { toast } from "@/lib/toast"
import { brand, cn } from "@/lib/utils"
import { CallDetailView, CallHistoryList, type CallRow, type LiveTab, mmss, RecentCallsPreview } from "@/components/live-history"
import { ApprovalCard, WorkItem } from "@/components/live-jobs"

export type LiveConfig = { assistant_name: string; live_ready: boolean; caller_display_name: string; voices_limit?: number; phone_line?: string; phone_display?: string; phone_bound?: string | null }

const HIFI_KEY = "stevin-live-hifi"
const ERROR_TEXT: Record<CallError, string> = {
  unavailable: tr("实时对话暂时不可用，请稍后再试。"),
  refused: tr("这次没能接通，请再试一次。"),
  network: tr("网络连接失败，检查网络后重试。"),
  mic: tr("没能打开麦克风。在地址栏的网站设置里把麦克风改为「允许」，然后重试。"),
  dropped: tr("连接断了。网络恢复后再开始一次。"),
}
// The state's dot: muted when idle/muted, amber while waiting on you.
const DOT: Record<string, string> = { ready: "bg-muted-foreground/40", waiting: "bg-warning", muted: "bg-muted-foreground/40" }

function LiveConfigDialog({
  open,
  onOpenChange,
  hifi,
  onHifiChange,
  inCall,
  phoneDisplay,
  phoneLine,
  onOpenVoices,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  hifi: boolean
  onHifiChange: (on: boolean) => void
  inCall: boolean
  phoneDisplay?: string
  phoneLine?: string
  onOpenVoices?: () => void
}) {
  const { can } = useSession()
  const [devices, setDevices] = React.useState<MediaDeviceInfo[]>([])
  const [saved, setSaved] = React.useState(savedMic)

  React.useEffect(() => {
    if (!open) return
    const media = navigator.mediaDevices
    if (!media?.enumerateDevices) return
    const read = () => { void media.enumerateDevices().then(setDevices).catch(() => {}) }
    read()
    media.addEventListener("devicechange", read)
    return () => { media.removeEventListener("devicechange", read) }
  }, [open])

  const micChoices = [{ value: DEFAULT_MIC, label: tr("系统默认") }, ...micOptions(devices)]

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        onOpenAutoFocus={(e) => {
          const panel = e.currentTarget as HTMLElement
          setSaved(savedMic())
          e.preventDefault()
          panel.focus()
        }}
        className="flex h-[min(85vh,720px)] w-[calc(100%-2rem)] max-w-3xl! flex-col gap-0 overflow-hidden p-0 max-sm:h-svh max-sm:w-full max-sm:max-w-full! max-sm:rounded-none"
      >
        <div className="flex h-12 shrink-0 items-center justify-between border-b pr-2.5 pl-5">
          <DialogTitle className="text-base font-semibold">{tr("实时对话配置")}</DialogTitle>
          <DialogDescription className="sr-only">{tr("通话设备、电话接入与工作区语音提示词。")}</DialogDescription>
          <DialogClose asChild>
            <Button variant="ghost" size="icon-sm" className={SETTING_ICON_BUTTON} aria-label={tr("关闭")}>
              <X />
            </Button>
          </DialogClose>
        </div>
        <ScrollArea className="min-h-0 flex-1 [&_[data-slot=scroll-area-scrollbar]]:my-1">
          <div className="flex flex-col gap-9 px-8 py-6 max-sm:px-4">
            <section className="flex flex-col gap-2.5">
              <div className="flex flex-col gap-1">
                <h3 className="text-base font-semibold tracking-[-0.01em]">{tr("通话设置")}</h3>
                <p className="text-xs leading-5 text-muted-foreground">{tr("只保存在这台设备的浏览器里。")}</p>
              </div>
              <FieldGroup className={SETTING_ROWS}>
                <SettingRow inline label={tr("麦克风")} description={tr("允许使用麦克风后才能看到设备名称。下次通话生效。")}>
                  <MenuSelect
                    label={tr("麦克风")}
                    value={pickMic(saved, devices)}
                    onValueChange={(id) => { saveMic(id); setSaved(id); toast.success(tr("已保存")) }}
                    align="end"
                    className={SETTING_CONTROL}
                    contentClassName={SETTING_MENU}
                    options={micChoices}
                  />
                </SettingRow>
                <SettingRow inline label={tr("高保真音频")}>
                  <Switch
                    aria-label={tr("高保真音频")}
                    checked={hifi}
                    disabled={inCall}
                    onCheckedChange={onHifiChange}
                  />
                </SettingRow>
                {onOpenVoices && (
                  <SettingRow inline label={tr("我的音色")}>
                    <Button variant="secondary" size="sm" className="h-8 gap-1.5" onClick={onOpenVoices}>
                      <AudioLines className="size-4" />
                      {tr("打开")}
                    </Button>
                  </SettingRow>
                )}
                <SettingRow inline label={tr("电话接入")}>
                  {phoneDisplay ? (
                    <a href={`tel:${phoneLine || phoneDisplay}`} className="inline-flex items-center gap-1.5 text-sm tabular-nums text-foreground hover:underline">
                      <Phone className="size-3.5 text-muted-foreground" />
                      {phoneDisplay}
                    </a>
                  ) : (
                    <span className="text-sm text-muted-foreground">{tr("未配置号码")}</span>
                  )}
                </SettingRow>
              </FieldGroup>
            </section>
            {can("models:write") && (
              <VoicePrompts phoneEnabled={Boolean(phoneDisplay)} />
            )}
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  )
}

export function LiveCallPage({ sub }: { sub?: string }) {
  const qc = useQueryClient()
  const config = useQuery(liveConfigQuery)
  const callsQuery = useQuery(liveCallsQuery)
  React.useEffect(() => {
    // Clear history saved by the old cache, which survived sign-out in this tab.
    try { sessionStorage.removeItem("stevin-live-calls-cache") } catch { /* private window */ }
  }, [])
  const recentCalls = callsQuery.data?.calls ?? []
  const callsPending = callsQuery.isPending && !callsQuery.data
  const [hifi, setHifiState] = React.useState(() => { try { return localStorage.getItem(HIFI_KEY) === "1" } catch { return false } })
  const setHifi = (on: boolean) => { setHifiState(on); try { localStorage.setItem(HIFI_KEY, on ? "1" : "0") } catch { /* private window */ } }
  const call = useLiveCall({ hifi })
  const [view, setView] = React.useState<LiveTab>("voice")
  const [search, setSearch] = React.useState("")
  const [configOpen, setConfigOpen] = React.useState(false)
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
    else if (call.state === "idle" && wasLive.current) {
      wasLive.current = false
      setEnded(talked.current)
      void qc.invalidateQueries({ queryKey: ["live", "calls"] })
      const t = setTimeout(() => void qc.invalidateQueries({ queryKey: ["live", "calls"] }), 800)
      return () => clearTimeout(t)
    }
  }, [live, call.state, qc])
  React.useEffect(() => {
    const on = () => {
      if (call.state === "connecting" || call.state === "live") {
        call.setMuted(!call.muted)
      }
    }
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
  const activeView: LiveTab = inCall
    ? (view === "transcript" ? "transcript" : "voice")
    : (view === "history" ? "history" : "voice")
  const tabs = React.useMemo(
    () =>
      [
        { id: "voice" as const, label: tr("语音") },
        { id: "history" as const, label: tr("通话记录") },
      ] as const,
    [],
  )
  const activeRunning = running[running.length - 1]
  const activeStep = activeRunning?.steps[activeRunning.steps.length - 1]?.text
  const thinkingText = (activeStep && activeStep !== "…" ? activeStep : "") || tr("正在思考…")
  const lens = call.state === "idle" ? "ready" : call.state === "connecting" ? "connecting" : call.muted && phase === "open" ? "muted" : phase === "open" ? "listening" : phase
  // Show the top status pill under VoiceLens for connecting/ending/network/thinking/muted states.
  const stated = call.state === "connecting" || call.state === "ending" || (live && (call.unstable || Boolean(activeRunning) || (call.muted && phase === "open")))

  const captionBox = React.useRef<HTMLDivElement>(null)
  const [captionOverflow, setCaptionOverflow] = React.useState(false)
  React.useLayoutEffect(() => {
    const el = captionBox.current
    if (!el) { setCaptionOverflow(false); return }
    el.scrollTop = el.scrollHeight
    setCaptionOverflow(el.scrollHeight > el.clientHeight + 2)
  }, [last?.key, last?.text, inCall])

  // The record: lines and work items in the order they began.
  const record = [...call.lines.map((l) => ({ at: l.at, line: l, job: undefined })), ...call.jobs.map((j) => ({ at: j.at, job: j, line: undefined }))].sort((a, b) => a.at - b.at)

  if (config.data && !config.data.live_ready) return (
    <Alert><Mic /><AlertTitle>{tr("实时对话还没准备好")}</AlertTitle><AlertDescription>{tr("这个工作区的语音服务还没配置好。请联系管理员。")}</AlertDescription></Alert>
  )
  const openCall = (c: CallRow) => navigate(`live/${encodeURIComponent(c.call_sid)}`)
  if (!inCall && sub) {
    let callSid = sub
    try { callSid = decodeURIComponent(sub) } catch { /* keep raw */ }
    const summary = recentCalls.find((c) => c.call_sid === callSid)
    return <CallDetailView callSid={callSid} summary={summary} onNewCall={() => navigate("live")} />
  }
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
    <Button
      ref={startButton}
      size="lg"
      className="h-10 gap-2 rounded-full px-5 text-sm font-medium shadow-xs max-sm:h-11 max-sm:px-6"
      disabled={call.state === "connecting"}
      onClick={begin}
    >
      <AudioLines className="size-4" />
      {tr("开始通话")}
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
    <div className="flex h-full min-h-0 flex-1 flex-col">
      <TopBar slot="actions">
        {!inCall && activeView === "history" && <ListSearch value={search} onChange={setSearch} label={tr("搜索通话记录")} />}
        {inCall && (
          <Button
            variant={activeView === "transcript" ? "secondary" : "ghost"}
            size="sm"
            aria-pressed={activeView === "transcript"}
            aria-label={tr("逐字稿")}
            onClick={() => setView(activeView === "transcript" ? "voice" : "transcript")}
            className={cn(
              "h-8 gap-1.5",
              activeView === "transcript" ? "text-foreground" : "text-text-secondary hover:text-foreground",
            )}
          >
            <FileText className="size-4" />
            <span className="hidden sm:inline">{tr("逐字稿")}</span>
          </Button>
        )}
        <Button variant="secondary" size="sm" className="h-8 gap-1.5" onClick={() => setConfigOpen(true)}>
          <SlidersHorizontal className="size-4" />
          {tr("配置")}
        </Button>
      </TopBar>
      {!inCall && (
        <div className="mx-auto w-full max-w-[970px] shrink-0 px-6 pt-[3px]">
          <DetailTabs
            value={activeView}
            onValueChange={(v) => setView(v)}
            tabs={tabs}
            label={tr("实时对话")}
            variant="plain"
          />
        </div>
      )}
      {activeView === "history" ? (
        <div className="flex min-h-0 w-full flex-1 flex-col overflow-hidden">
          <CallHistoryList
            calls={recentCalls}
            query={search}
            loading={callsQuery.isLoading}
            error={callsQuery.isError}
            onRetry={() => void callsQuery.refetch()}
            onOpen={openCall}
          />
        </div>
      ) : activeView === "voice" ? (
      <div className={cn("mx-auto flex min-h-0 w-full max-w-[688px] flex-1 flex-col justify-center gap-3 overflow-hidden px-6 pb-4", !inCall && !callsPending && !recentCalls.length && "pb-[min(12svh,6rem)]")}>
          <div className="flex min-h-0 flex-1 flex-col items-center gap-4 pb-2 text-center">
            {/* The stage: the voice, what it is doing, the latest words, and what it is working on. */}
            <div className={cn("flex min-h-0 w-full flex-1 flex-col items-center justify-center", inCall ? "gap-4" : "gap-4")}>
              {!inCall && (
                <div className={cn("flex flex-col items-center gap-1 transition-opacity", call.state === "connecting" && "opacity-60")}>
                  <h2 className="text-base font-medium text-foreground/85">
                    {ended !== null ? tr("通话已结束") : tr("今天想聊点什么？")}
                  </h2>
                  {ended !== null && (
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {tr("本次通话时长 {0}", [mmss(ended)])}
                    </p>
                  )}
                </div>
              )}
              <div className={cn("relative flex size-44 shrink-0 items-center justify-center max-sm:size-36",
                live && !stated && "motion-safe:animate-lens-listening")}>
                <VoiceLens label={label} state={lens} />
              </div>
              {/* Shown during connecting/ending/in-call; thinking & status live here above the caption. */}
              {(inCall || call.state === "connecting") && (
                <div aria-hidden={!stated} className={cn("inline-flex h-7 max-w-[min(86vw,26rem)] items-center gap-1.5 rounded-full border border-border/70 bg-background/85 px-3 text-xs font-medium text-muted-foreground", !stated && "invisible")}>
                  {call.state === "connecting" || call.state === "ending" || (live && !call.unstable && Boolean(activeRunning)) ? (
                    <Spinner className="size-3 shrink-0" />
                  ) : (
                    <span className={cn("size-1.5 shrink-0 rounded-full", DOT[lens] ?? "bg-warning")} />
                  )}
                  <span className={cn("truncate", live && !call.unstable && Boolean(activeRunning) && "shimmer")}>
                    {call.state === "connecting" || call.state === "ending" || call.unstable
                      ? label
                      : activeRunning
                        ? thinkingText
                        : label}
                  </span>
                  {live && !call.unstable && activeRunning?.mode === "client" && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="-mr-1.5 h-5 shrink-0 rounded-full px-2 text-xs text-muted-foreground hover:text-foreground"
                      disabled={!!activeRunning.deciding}
                      onClick={() => call.decide(activeRunning, "cancel")}
                    >
                      {tr("取消")}
                    </Button>
                  )}
                </div>
              )}
              {inCall && (
                <div className="flex min-h-[7.5rem] w-full max-w-[34rem] shrink-0 flex-col items-center gap-2">
                  {last && (
                    <div key={last.key} aria-live="polite" className={cn("flex w-full flex-col items-center gap-1.5 duration-300 animate-in fade-in", call.state === "ending" && "opacity-60")}>
                      <span className={cn("text-xs font-medium", last.who === "stevin" ? "text-foreground/70" : "text-muted-foreground")}>
                        {last.who === "you" ? tr("你") : last.who === "stevin" ? name : tr("系统")}
                      </span>
                      {/* Up to four full lines without clipping; longer replies scroll smoothly to the newest words with a soft top fade. */}
                      <div
                        ref={captionBox}
                        className={cn(
                          "max-h-[7.5rem] w-full overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
                          captionOverflow && "mask-t-from-80%",
                        )}
                      >
                        <p className={cn("text-base leading-7", last.who === "stevin" ? "text-foreground" : "text-muted-foreground")}>{last.text}</p>
                      </div>
                    </div>
                  )}
                </div>
              )}
              {waiting.length > 0 && (
                <div className="flex w-full max-w-[34rem] flex-col items-center gap-2.5">
                  {waiting.slice(0, 2).map((j, idx) => (
                    <ApprovalCard key={j.id} job={j} onDecide={live ? call.decide : undefined} voiceHint={idx === waiting.slice(0, 2).length - 1} muted={call.muted} />
                  ))}
                </div>
              )}
              {!inCall && (
                <div className="flex w-full max-w-[34rem] flex-col items-center gap-2.5 pt-1">
                  {controls}
                  {errorNote ? <div className="w-full">{errorNote}</div> : !callsPending && !recentCalls.length && ended === null ? (
                    <p className="text-xs text-muted-foreground">{tr("开始后会使用你的麦克风，你允许了才会开启。")}</p>
                  ) : null}
                </div>
              )}
            </div>
            {!inCall && <RecentCallsPreview calls={recentCalls} loading={callsPending} onOpen={openCall} onViewAll={() => setView("history")} />}
            {/* In a call the pill stays at the foot, where the record keeps it too. */}
            {inCall && <div className="flex w-full shrink-0 flex-col items-center gap-3 px-1 pb-2">{errorNote && <div className="w-full max-w-[34rem]">{errorNote}</div>}{controls}</div>}
          </div>
      </div>
        ) : (
          <div className="flex min-h-0 w-full flex-1 flex-col">
            {errorNote && <div className="mx-auto w-full max-w-[740px] px-6 pt-2">{errorNote}</div>}
            <MessageScrollerProvider>
              <MessageScroller className="flex-1">
                <MessageScrollerViewport>
                  <MessageScrollerContent className="mx-auto w-full max-w-[740px] gap-6 px-6 pt-4 pb-8">
                    {!record.length ? (
                      <PageEmpty description={tr("通话过程中的文字记录会显示在这里。")} />
                    ) : (
                      record.map((r) => (
                        <MessageScrollerItem key={r.job ? `j-${r.job.id}` : r.line!.key}>
                          {r.job ? (
                            <Message align="start">
                              <MessageContent>
                                <WorkItem job={r.job} onDecide={live ? call.decide : undefined} />
                              </MessageContent>
                            </Message>
                          ) : r.line ? (
                            r.line.who === "you" ? (
                              <Message align="end">
                                <MessageContent className="gap-1.5">
                                  <Bubble align="end" variant="muted">
                                    <BubbleContent className="rounded-2xl px-4 py-2.5 whitespace-pre-wrap break-words">
                                      {r.line.text}
                                    </BubbleContent>
                                  </Bubble>
                                </MessageContent>
                              </Message>
                            ) : r.line.who === "note" ? (
                              <div className="flex justify-center">
                                <span className="rounded-full bg-muted/60 px-3 py-1 text-xs text-muted-foreground">
                                  {r.line.text}
                                </span>
                              </div>
                            ) : (
                              <Message align="start">
                                <MessageContent className="gap-3">
                                  <Markdown
                                    breaks
                                    text={r.line.text}
                                    className="[&_table]:text-[13px] [&_table]:leading-5"
                                  />
                                </MessageContent>
                              </Message>
                            )
                          ) : null}
                        </MessageScrollerItem>
                      ))
                    )}
                  </MessageScrollerContent>
                </MessageScrollerViewport>
                <MessageScrollerButton aria-label={tr("回到最新")} />
              </MessageScroller>
            </MessageScrollerProvider>
            <div className="flex w-full shrink-0 justify-center px-6 pb-4 pt-2">{controls}</div>
          </div>
      )}
      <LiveConfigDialog
        open={configOpen}
        onOpenChange={setConfigOpen}
        hifi={hifi}
        onHifiChange={setHifi}
        inCall={inCall}
        phoneDisplay={config.data?.phone_display}
        phoneLine={config.data?.phone_line}
        // Only where core has personal voices (an older core sends no limit).
        onOpenVoices={config.data?.voices_limit ? () => { setConfigOpen(false); setVoicesOpen(true) } : undefined}
      />
      <LiveVoicesDialog open={voicesOpen} onOpenChange={setVoicesOpen} inCall={live} />
    </div>
  )
}
