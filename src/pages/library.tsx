import { useDraftGuard } from "@/components/draft-guard"
import { cn, ICON_LINK } from "@/lib/utils"
import { parseUrlList, serializeUrlList, useUrlState } from "@/lib/url-state"
import { toast } from "@/lib/toast"
import { byName, ItemList, ItemRow, ListFilterSort, ListIcons, ListSearch, ListToolbar, LogoTile, MAIN_LIST_PAGE_SIZE, NoMatch, PageEmpty, RowMenu, TablePager, useListTools, usePaged } from "@/components/page-table"
import { useEffect, useRef, useState } from "react"
import { ArrowRight, ChevronRight, Download, Eye, FileAudio, FileText, History, Link2, Pause, Pencil, Play } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Item, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item"
import { library, transcriptPreview, type LibItem } from "@/data"
import { announceSaved, DetailGrid, DetailHead, DetailTabs, EditActions, Facts, FactTag, HeadMore, openDetail, Panel, PanelRow, Prop, Section } from "@/components/detail"
import { DropdownMenuItem } from "@/components/ui/dropdown-menu"
import { Textarea } from "@/components/ui/textarea"
import { tr } from "@/i18n"
import { Written } from "@/components/when"
import { LiveLibraryPage } from "@/pages/library-live"
import { useSession } from "@/session"

export function LibraryPage({ sub }: { sub?: string }) {
  const { live } = useSession()
  if (live) return <LiveLibraryPage sub={sub} />
  return <DemoLibraryPage sub={sub} />
}

function DemoLibraryPage({ sub }: { sub?: string }) {
  const all = library
  const [kindParam, setKindParam] = useUrlState("kind", "")
  const [ownerParam, setOwnerParam] = useUrlState("owner", "")
  const shown = sub ? all.find((l) => String(l.id) === sub) : undefined
  const owners = [...new Set(all.map((l) => l.owner))]
  const types = parseUrlList(kindParam, ["transcript", "file"], {
    "逐字稿": "transcript", Transcript: "transcript", "文件": "file", File: "file",
  })
  const selectedOwners = parseUrlList(ownerParam, owners)
  const setTypes = (values: string[]) => setKindParam(serializeUrlList(values, ["transcript", "file"]))
  const setOwners = (values: string[]) => setOwnerParam(serializeUrlList(values, owners))
  const kindOptions = [
    { value: "transcript", label: tr("逐字稿"), count: all.filter((l) => l.kind !== tr("文件")).length },
    { value: "file", label: tr("文件"), count: all.filter((l) => l.kind === tr("文件")).length },
  ]
  const ownerOptions = [
    ...owners.map((value) => ({ value, label: value, count: all.filter((l) => l.owner === value).length })),
  ]
  const clearLibraryFilters = () => { setKindParam(""); setOwnerParam("") }
  const rows = all.filter(
    (l) => (types.length === 0 || types.includes(l.kind === tr("文件") ? "file" : "transcript"))
      && (selectedOwners.length === 0 || selectedOwners.includes(l.owner)),
  )

  const tools = useListTools(rows, (l) => l.name, byName((l: LibItem) => l.name))
  const paged = usePaged(tools.rows, `${types.join(",")}|${selectedOwners.join(",")}|${tools.key}`, MAIN_LIST_PAGE_SIZE)
  if (shown) return <LibraryDetail key={shown.id} l={shown} />
  return (
    <div className="flex flex-col gap-4">
      {all.length > 0 && (
        <ListToolbar>
          <ListIcons>
            <ListSearch value={tools.q} onChange={tools.setQ} label={tr("搜索资料")} />
            <ListFilterSort
              sort={{ label: tr("排序|成员列表"), value: tools.sort, options: byName((l: LibItem) => l.name), onValueChange: tools.setSort }}
              menus={[
                { label: tr("归属人"), values: selectedOwners, options: ownerOptions, onValuesChange: setOwners, isDefault: selectedOwners.length === 0 },
                { label: tr("类型|资料"), values: types, options: kindOptions, onValuesChange: setTypes, isDefault: types.length === 0 },
              ]}
              onClear={clearLibraryFilters}
            />
          </ListIcons>
        </ListToolbar>
      )}

      {all.length === 0 ? (
        <PageEmpty title={tr("还没有资料")} description={tr("让 Stevin 生成文档、报告或会议纪要。保存后，文件会显示在这里。")} />
      ) : tools.rows.length ? (
          <ItemList filler={paged.filler}>
            {paged.rows.map((l) => (
              <ItemRow key={l.id} onOpen={() => openDetail("library", l.id)}
                media={<LogoTile>{l.kind === tr("逐字稿") ? <FileAudio /> : <FileText />}</LogoTile>}
                title={l.name} meta={<span className="tabular-nums">{l.kind} · {l.owner} · <Written text={l.created} label={tr("创建时间")} className="" /></span>}
                menu={<RowMenu items={[
                  { label: tr("查看详情"), icon: Eye, onSelect: () => openDetail("library", l.id) },
                  ...(l.kind === tr("逐字稿") ? [] : [{ label: tr("下载"), icon: Download, onSelect: () => toast(tr("开始下载 {0}", [l.name])) }]),
                ]} />} />
            ))}
          </ItemList>
        ) : !tools.searching && selectedOwners.length === 0 && types.length === 1 ? (
          <PageEmpty title={types[0] === "file" ? tr("还没有文件") : tr("还没有逐字稿")}
            description={types[0] === "file" ? tr("让 Stevin 生成文档、报告或会议纪要。保存后，文件会显示在这里。") : tr("已保存的逐字稿会显示在这里。")} />
        ) : <NoMatch>{tools.searching ? tr("没有与「{0}」匹配的资料", [tools.q.trim()]) : tr("没有符合筛选条件的资料")}</NoMatch>}
      <TablePager paged={paged} />

    </div>
  )
}

const ext = (name: string) => name.split(".").pop()?.toUpperCase() ?? tr("文件")

// A file's or a recording's own page (#library/1), as the console's reader. A recording: its
// summary and the transcript, with its parts and speakers at the side. A file: its preview,
// with the details and the versions at the side, and Download in the head.
//
// 编辑 renames it (a file keeps its extension) and, for a recording, opens its summary.
const SUMMARY = tr("确定 11 月 8 日凌晨做数据迁移，预计 3 小时、期间只读；回滚靠全量快照加增量日志，20 分钟内完成。会后由林晓雨把迁移和回滚文档发给星河科技。")
const secondsOf = (value: string) => value.split(":").reduce((sum, part) => sum * 60 + Number(part), 0)
const timeLabel = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`

function LibraryDetail({ l }: { l: LibItem }) {
  const isRec = l.kind === tr("逐字稿")
  const speakers = [...new Set(transcriptPreview.map((t) => t.who))]
  const [edit, setEdit] = useState<{ name: string; summary: string } | null>(null)
  const [playerTime, setPlayerTime] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [activeLine, setActiveLine] = useState<number | null>(null)
  const [tab, setTab] = useState<"overview" | "text">("overview")
  const paragraphRefs = useRef<(HTMLDivElement | null)[]>([])
  const highlightTimer = useRef<number | undefined>(undefined)
  const totalSeconds = Math.max(60, Number(l.size.match(/\d+/)?.[0] ?? 38) * 60)
  const isPlaying = playing && playerTime < totalSeconds
  const guard = useDraftGuard(!!edit && (edit.name !== l.name || edit.summary !== (l.summary ?? SUMMARY)))
  const jumpTo = (index: number, time: number) => {
    setPlayerTime(Math.min(time, totalSeconds))
    setActiveLine(index)
    setTab("text")
    if (highlightTimer.current !== undefined) window.clearTimeout(highlightTimer.current)
    highlightTimer.current = window.setTimeout(() => setActiveLine(null), 1300)
    // The line is on the 逐字稿 tab, which may only now be drawn.
    window.requestAnimationFrame(() => paragraphRefs.current[index]?.scrollIntoView({ behavior: "smooth", block: "center" }))
  }
  useEffect(() => {
    if (!isPlaying) return
    const timer = window.setTimeout(() => setPlayerTime((current) => Math.min(current + 1, totalSeconds)), 1000)
    return () => window.clearTimeout(timer)
  }, [isPlaying, playerTime, totalSeconds])
  const saveEdit = () => {
    if (!edit || !edit.name.trim()) return
    const name = edit.name.trim()
    // A file keeps its extension even if the new name drops it.
    const kept = !isRec && !name.includes(".") && l.name.includes(".") ? `${name}.${l.name.split(".").pop()}` : name
    guard.commit(() => Object.assign(l, { name: kept, summary: edit.summary.trim() || SUMMARY }))
    setEdit(null)
    announceSaved()
    toast.success(tr("已保存"), { description: kept })
  }
  return (
    <div className="flex flex-col gap-8">
      <DetailHead
        media={isRec ? <FileAudio className="size-5" /> : <FileText className="size-5" />}
        title={l.name}
        editTitle={edit ? { value: edit.name, onChange: (v) => setEdit({ ...edit, name: v }), label: tr("名称"), invalid: !edit.name.trim() } : undefined}
        // The same head as every second-level page: what kind of file it is first in the meta
        // line, and ⋯ (编辑, 下载, 复制链接) at the right.
        meta={<><span>{isRec ? tr("逐字稿") : ext(l.name)}</span><span>{l.size}</span></>}
        actions={edit ? <EditActions onCancel={() => guard.discard(() => setEdit(null))} onSave={saveEdit} disabled={!edit.name.trim()} /> : (
          <HeadMore>
            <DropdownMenuItem onSelect={() => setEdit({ name: l.name, summary: l.summary ?? SUMMARY })}><Pencil />{tr("编辑")}</DropdownMenuItem>
            {!isRec && <DropdownMenuItem onSelect={() => toast(tr("开始下载 {0}", [l.name]))}><Download />{tr("下载")}</DropdownMenuItem>}
            <DropdownMenuItem onSelect={() => toast.success(tr("已复制链接"))}><Link2 />{tr("复制链接")}</DropdownMenuItem>
          </HeadMore>
        )}
      />
      {/* The same parts as the live page: 概况 is what the recording is, 逐字稿 its lines. */}
      {isRec && !edit && <DetailTabs className="-mt-3 -mb-2" value={tab} onValueChange={setTab} label={tr("资料")}
        tabs={[{ id: "overview", label: tr("概况") }, { id: "text", label: tr("逐字稿") }]} />}
      {isRec && tab === "text" && !edit ? (
        <div className="max-w-3xl">
              <div className="flex items-center gap-3 rounded-xl border border-border bg-transparent px-3 py-2">
                <Button variant="ghost" size="icon-sm" aria-label={isPlaying ? tr("暂停录音") : tr("播放录音")} onClick={() => {
                  if (isPlaying) setPlaying(false)
                  else {
                    if (playerTime >= totalSeconds) setPlayerTime(0)
                    setPlaying(true)
                  }
                }}>
                  {isPlaying ? <Pause /> : <Play />}
                </Button>
                <div role="progressbar" aria-label={tr("播放进度")} aria-valuemin={0} aria-valuemax={totalSeconds} aria-valuenow={playerTime} className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full bg-foreground/70 transition-[width]" style={{ width: `${(playerTime / totalSeconds) * 100}%` }} />
                </div>
                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{timeLabel(playerTime)} / {timeLabel(totalSeconds)}</span>
              </div>
              {/* Each line a shadcn Item: the time as its media, who spoke and what they said. */}
              <ItemGroup className="mt-5 gap-4">
                {transcriptPreview.map((t, i) => (
                  <div key={i} ref={(element) => { paragraphRefs.current[i] = element }} className={`rounded-md transition-colors duration-500 ${activeLine === i ? "bg-muted" : ""}`}>
                    <Item size="sm" className="items-start gap-3 p-1">
                      <ItemMedia className="w-10 translate-y-0! self-start!">
                        <Button variant="ghost" size="sm" className="h-auto px-0 py-0 font-mono text-xs leading-4 text-muted-foreground tabular-nums" onClick={() => jumpTo(i, secondsOf(t.at))}>{t.at}</Button>
                      </ItemMedia>
                      <ItemContent className="gap-1">
                        <ItemTitle className="text-xs leading-4 font-medium text-muted-foreground">{t.who}</ItemTitle>
                        <ItemDescription className="line-clamp-none text-sm text-text-secondary">{t.text}</ItemDescription>
                      </ItemContent>
                    </Item>
                  </div>
                ))}
              </ItemGroup>
        </div>
      ) : isRec ? (
        <DetailGrid className="gap-x-12 gap-y-8" aside={
          <Facts>
            <Prop label={tr("类型")}><FactTag className="self-start">{tr("逐字稿")}</FactTag></Prop>
            <Prop label={tr("时长")}><span className="tabular-nums">{l.size}</span></Prop>
            <Prop label={tr("归属人")}><span>{l.owner}</span></Prop>
            <Prop label={tr("创建于")}><Written text={l.created} /></Prop>
          </Facts>
        }>
          {edit
            ? <Section title={tr("摘要")}><Textarea value={edit.summary} onChange={(e) => setEdit({ ...edit, summary: e.target.value })} aria-label={tr("摘要")} className="min-h-28" /></Section>
            : <p className="max-w-3xl text-sm leading-6 whitespace-pre-wrap [overflow-wrap:anywhere]">{l.summary ?? SUMMARY}</p>}
          {!edit && <Section title={tr("章节")} hint={tr("{0} 轮对话", [l.parts ?? 1])}>
            <Panel role="list">
              {Array.from({ length: l.parts ?? 1 }, (_, i) => (
                <PanelRow key={i} role="listitem" className="p-0">
                  <button type="button" className="flex min-h-12 w-full min-w-0 items-center gap-3 py-2 text-left outline-none focus-visible:underline" onClick={() => jumpTo(Math.min(Math.round(i * (transcriptPreview.length - 1) / Math.max(1, (l.parts ?? 1) - 1)), transcriptPreview.length - 1), i * 7 * 60)}>
                    <span className="w-6 shrink-0 font-mono text-xs text-muted-foreground tabular-nums">{String(i + 1).padStart(2, "0")}</span>
                    <span className="min-w-0 flex-1 text-sm tabular-nums">{`${String(i * 7).padStart(2, "0")}:00–${String(i * 7 + 7).padStart(2, "0")}:00`}</span>
                    <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{tr("{0} 段话", [8 + ((i * 5) % 9)])}</span>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                  </button>
                </PanelRow>
              ))}
            </Panel>
          </Section>}
          {!edit && <Section title={tr("说话人")} hint={tr("{0} 位", [speakers.length])}>
            <Panel role="list">
              {speakers.map((w) => (
                <PanelRow key={w} role="listitem"><span className="min-w-0 flex-1 truncate">{w}</span><span className="shrink-0 text-xs text-muted-foreground tabular-nums">{tr("{0} 轮对话", [transcriptPreview.filter((t) => t.who === w).length])}</span></PanelRow>
              ))}
            </Panel>
          </Section>}
        </DetailGrid>
      ) : (
        <DetailGrid className="gap-x-12 gap-y-8" aside={
          <Facts>
            <Prop label={tr("文件名")}><span className="break-all">{l.name}</span></Prop>
            <Prop label={tr("类型")}><FactTag className="self-start">{ext(l.name)}</FactTag></Prop>
            <Prop label={tr("大小")}><span className="tabular-nums">{l.size}</span></Prop>
            <Prop label={tr("归属人")}><span>{l.owner}</span></Prop>
            <Prop label={tr("创建于")}><Written text={l.created} /></Prop>
          </Facts>
        }>
          <Section title={tr("文件")}>
            <Panel>
              <PanelRow>
                <FileText className="size-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1 truncate text-sm">{l.name}</span>
                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{l.size}</span>
                <Button size="sm" variant="outline" className="-mr-1" onClick={() => toast(tr("开始下载 {0}", [l.name]))}><Download data-icon="inline-start" />{tr("下载")}</Button>
              </PanelRow>
            </Panel>
          </Section>
          <Section title={tr("版本")} hint={tr("{0} 个", [2])}>
            <Panel role="list">
              <PanelRow role="listitem"><History className="size-4 shrink-0 text-muted-foreground" /><span className="font-mono text-xs">v2</span><Written text={l.created} className="text-xs text-muted-foreground tabular-nums" /><FactTag className="ml-auto bg-background">{tr("当前")}</FactTag></PanelRow>
              <PanelRow role="listitem"><History className="size-4 shrink-0 text-muted-foreground" /><span className="font-mono text-xs">v1</span><Written text={tr("10月20日 09:12")} className="text-xs text-muted-foreground tabular-nums" /><a href={`/library/${l.id}`} className={cn(ICON_LINK, "ml-auto")}>{tr("查看")}<ArrowRight /></a></PanelRow>
            </Panel>
          </Section>
        </DetailGrid>
      )}
    </div>
  )
}
