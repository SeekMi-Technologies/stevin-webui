import { useDraftGuard } from "@/components/draft-guard"
import { useDemo } from "@/demo"
import { toast } from "sonner"
import { ActiveFilters, byName, OpenableTableRow, FillerRows, ListFilterMenu, ListIcons, ListSearch, ListSort, ListTable, ListToolbar, LogoTile, NameCell, NoMatch, PageEmpty, RowMenu, TablePager, useListTools, usePaged } from "@/components/page-table"
import { useEffect, useRef, useState } from "react"
import { Download, Eye, FileAudio, FileText, Library, Link2, Pause, Play, Upload } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Item, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item"
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { library, transcriptPreview, type LibItem } from "@/data"
import { announceSaved, DetailGrid, DetailHead, EditActions, HeadEdit, HeadMore, openDetail, Prop, SidePanel } from "@/components/detail"
import { DropdownMenuItem } from "@/components/ui/dropdown-menu"
import { Textarea } from "@/components/ui/textarea"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { tr } from "@/i18n"

export function LibraryPage({ sub }: { sub?: string }) {
  const { fresh } = useDemo()
  const all = fresh ? [] : library
  const [kind, setKind] = useState("all")
  const [owner, setOwner] = useState("all")
  const upload = useRef<HTMLInputElement>(null)
  const shown = sub ? all.find((l) => String(l.id) === sub) : undefined
  const owners = [...new Set(all.map((l) => l.owner))]
  const rows = all.filter(
    (l) => (kind === "all" || l.kind === kind) && (owner === "all" || l.owner === owner),
  )

  const tools = useListTools(rows, (l) => l.name, byName((l: LibItem) => l.name))
  const paged = usePaged(tools.rows, `${kind}|${owner}|${tools.key}`)
  if (shown) return <LibraryDetail key={shown.id} l={shown} />
  return (
    <div className="flex flex-col gap-4">
      <ListToolbar value={kind} onValueChange={setKind} tabs={[
        { value: "all", label: tr("全部"), count: all.length },
        { value: tr("逐字稿"), label: tr("逐字稿"), count: all.filter((l) => l.kind === tr("逐字稿")).length },
        { value: tr("文件"), label: tr("文件"), count: all.filter((l) => l.kind === tr("文件")).length },
      ]}>
        <ListIcons>
          <ListSearch value={tools.q} onChange={tools.setQ} label={tr("搜索资料")} />
          <ListFilterMenu value={owner} onValueChange={setOwner} label={tr("按归属人筛选")} all={tr("全部归属人")} options={owners.map((o) => ({ value: o, label: o }))} />
          <ListSort value={tools.sort} onValueChange={tools.setSort} options={byName((l: LibItem) => l.name)} />
        </ListIcons>
        <Button aria-label={tr("上传")} onClick={() => upload.current?.click()}>
          <Upload data-icon="inline-start" /><span className="max-sm:hidden">{tr("上传")}</span>
        </Button>
        <input ref={upload} type="file" multiple aria-label={tr("上传")} className="sr-only" onChange={(e) => {
          const count = e.currentTarget.files?.length ?? 0
          toast(tr("已上传 {0} 个文件", [count]))
          e.currentTarget.value = ""
        }} />
      </ListToolbar>

      <ActiveFilters items={owner === "all" ? [] : [{ label: `${tr("归属人")}：${owner}`, onClear: () => setOwner("all") }]} />

      {/* Nothing saved yet (a first login): the segments stay, all at 0, the empty state under. */}
      {all.length === 0 ? (
        <PageEmpty icon={<Library />} title={tr("还没有资料")} description={tr("在任意聊天中，让 Stevin 帮你创建内容。")} />
      ) : tools.rows.length ? (
          <ListTable>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>{tr("名称")}</TableHead>
                <TableHead className="hidden w-28 text-right sm:table-cell">{tr("时长 / 大小")}</TableHead>
                <TableHead className="w-36">{tr("创建时间")}</TableHead>
                <TableHead className="w-12" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {paged.rows.map((l) => (
                <OpenableTableRow key={l.id} onOpen={() => openDetail("library", l.id)}>
                  <TableCell className="max-w-0">
                    <NameCell media={<LogoTile>{l.kind === tr("逐字稿") ? <FileAudio /> : <FileText />}</LogoTile>} title={l.name} sub={l.owner} />
                  </TableCell>
                  <TableCell className="hidden text-right tabular-nums sm:table-cell">{l.size}</TableCell>
                  <TableCell className="text-muted-foreground! tabular-nums">{l.created}</TableCell>
                  <TableCell>
                    <RowMenu items={[
                      { label: tr("查看详情"), icon: Eye, onSelect: () => openDetail("library", l.id) },
                      ...(l.kind === tr("逐字稿") ? [] : [{ label: tr("下载"), icon: Download, onSelect: () => toast(tr("开始下载 {0}", [l.name])) }]),
                    ]} />
                  </TableCell>
                </OpenableTableRow>
              ))}
              <FillerRows paged={paged} cols={4} />
            </TableBody>
          </ListTable>
        ) : <NoMatch onClear={() => { setKind("all"); setOwner("all"); tools.setQ("") }} />}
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
  const paragraphRefs = useRef<(HTMLDivElement | null)[]>([])
  const highlightTimer = useRef<number | undefined>(undefined)
  const totalSeconds = Math.max(60, Number(l.size.match(/\d+/)?.[0] ?? 38) * 60)
  const isPlaying = playing && playerTime < totalSeconds
  const guard = useDraftGuard(!!edit && (edit.name !== l.name || edit.summary !== (l.summary ?? SUMMARY)))
  const jumpTo = (index: number, time: number) => {
    setPlayerTime(Math.min(time, totalSeconds))
    setActiveLine(index)
    if (highlightTimer.current !== undefined) window.clearTimeout(highlightTimer.current)
    highlightTimer.current = window.setTimeout(() => setActiveLine(null), 1300)
    paragraphRefs.current[index]?.scrollIntoView({ behavior: "smooth", block: "center" })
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
    toast(tr("已保存"), { description: kept })
  }
  return (
    <div className="flex flex-col gap-8">
      <DetailHead
        media={isRec ? <FileAudio /> : <FileText />}
        title={l.name}
        editTitle={edit ? { value: edit.name, onChange: (v) => setEdit({ ...edit, name: v }), label: tr("名称"), invalid: !edit.name.trim() } : undefined}
        // The same head as every second-level page: what kind of file it is first in the meta
        // line, 编辑 and ⋯ (下载, 复制链接) at the right.
        meta={<><span>{isRec ? tr("逐字稿") : ext(l.name)}</span><span>{l.size}</span></>}
        actions={edit ? <EditActions onCancel={() => guard.discard(() => setEdit(null))} onSave={saveEdit} disabled={!edit.name.trim()} /> : <>
          <HeadEdit onClick={() => setEdit({ name: l.name, summary: l.summary ?? SUMMARY })} />
          <HeadMore>
            {!isRec && <DropdownMenuItem onSelect={() => toast(tr("开始下载 {0}", [l.name]))}><Download />{tr("下载")}</DropdownMenuItem>}
            <DropdownMenuItem onSelect={() => toast(tr("已复制链接"))}><Link2 />{tr("复制链接")}</DropdownMenuItem>
          </HeadMore>
        </>}
      />
      {isRec ? (
        // As every second-level page: the main column holds the summary and transcript, the grey
        // panel at the right what the recording is, its chapters and its speakers.
        <DetailGrid aside={
          <SidePanel>
            <Prop label={tr("时长")}><span>{l.size}</span></Prop>
            <Prop label={tr("归属人")}><span>{l.owner}</span></Prop>
            <Prop label={tr("创建于")}><span>{l.created}</span></Prop>
            <Prop label={tr("章节")}>
              {Array.from({ length: l.parts ?? 1 }, (_, i) => (
                <Button key={i} variant="ghost" size="sm" className="h-auto w-full justify-start gap-2 px-1 py-1 font-normal tabular-nums" onClick={() => jumpTo(Math.min(Math.round(i * (transcriptPreview.length - 1) / Math.max(1, (l.parts ?? 1) - 1)), transcriptPreview.length - 1), i * 7 * 60)}>
                  <span className="font-mono text-xs text-muted-foreground">{String(i + 1).padStart(2, "0")}</span>
                  {`${String(i * 7).padStart(2, "0")}:00–${String(i * 7 + 7).padStart(2, "0")}:00`}
                  <span className="ml-auto text-xs text-muted-foreground">{tr("{0} 段话", [8 + ((i * 5) % 9)])}</span>
                </Button>
              ))}
            </Prop>
            <Prop label={tr("说话人")}>
              {speakers.map((w) => (
                <span key={w} className="flex items-center gap-2">{w}<span className="ml-auto text-xs text-muted-foreground tabular-nums">{tr("{0} 段", [transcriptPreview.filter((t) => t.who === w).length])}</span></span>
              ))}
            </Prop>
          </SidePanel>
        }>
          <Card>
            <CardHeader><CardTitle>{tr("摘要")}</CardTitle></CardHeader>
            <CardContent className="text-text-secondary">
              {edit ? <Textarea value={edit.summary} onChange={(e) => setEdit({ ...edit, summary: e.target.value })} aria-label={tr("摘要")} className="min-h-28 text-foreground" /> : l.summary ?? SUMMARY}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>{tr("逐字稿")}</CardTitle></CardHeader>
            <CardContent>
              <div className="mb-5 flex items-center gap-3 rounded-lg border bg-background px-3 py-2">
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
              <ItemGroup className="gap-4">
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
            </CardContent>
          </Card>
        </DetailGrid>
      ) : (
        <DetailGrid aside={
          <SidePanel>
            <Prop label={tr("文件名")}><span className="font-mono text-xs break-all">{l.name}</span></Prop>
            <Prop label={l.kind === tr("逐字稿") ? tr("时长") : tr("大小")}><span>{l.size}</span></Prop>
            <Prop label={tr("归属人")}><span>{l.owner}</span></Prop>
            <Prop label={tr("创建于")}><span>{l.created}</span></Prop>
            <Prop label={tr("版本")}>
              <span className="flex items-center gap-2">v2 · {l.created}<Badge variant="secondary" className="ml-auto bg-background">{tr("当前")}</Badge></span>
              <a href={`#library/${l.id}`} className="text-muted-foreground hover:underline">{tr("v1 · 10月20日 09:12")}</a>
            </Prop>
          </SidePanel>
        }>
          <Card>
            <CardHeader><CardTitle>{tr("预览")}</CardTitle></CardHeader>
            <CardContent>
              <PageEmpty compact icon={<FileText />} title={tr("{0} 文件", [ext(l.name)])} description={tr("暂不支持预览，请下载后查看。")}>
                <Button variant="secondary" onClick={() => toast(tr("开始下载 {0}", [l.name]))}><Download data-icon="inline-start" />{tr("下载")}</Button>
              </PageEmpty>
            </CardContent>
          </Card>
        </DetailGrid>
      )}
    </div>
  )
}
