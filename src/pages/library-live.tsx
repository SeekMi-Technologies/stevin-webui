// The library on core's data (console/routers/library.py): every transcript and saved file the
// signed-in person may read, under the same scope the agent reads them with. Artifacts are
// immutable, so there is nothing to edit: a transcript reads (summary, its sections or its
// text), a file downloads (GET /api/artifacts/{id}/download), each version its own row.
import { useUrlState } from "@/lib/url-state"
import * as React from "react"
import { useQuery } from "@tanstack/react-query"
import { Download, Eye, FileAudio, FileText, Library, Link2 } from "lucide-react"
import { toast } from "sonner"

import { Block, DetailGrid, DetailHead, HeadMore, openDetail, useListed, Prop, SidePanel } from "@/components/detail"
import { ActiveFilters, byName, FillerRows, ListFilterMenu, ListIcons, ListSearch, ListSort, ListTable, ListToolbar, LogoTile, NameCell, NoMatch, OpenableTableRow, PageEmpty, RowMenu, TablePager, useListTools, usePaged } from "@/components/page-table"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { CardContent } from "@/components/ui/card"
import { DropdownMenuItem } from "@/components/ui/dropdown-menu"
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { lang, tr } from "@/i18n"
import { api, ApiError } from "@/lib/api"
import { stamp } from "@/lib/tasks"
import { cn } from "@/lib/utils"
import { ListSkeleton, LoadError } from "@/components/page-table"
import { DetailSkeleton } from "@/components/detail"
import { ScrollBox } from "@/components/scroll-box"

type Listed = {
  id: string; kind: string; created: string | null; chars: number; person_id: string; person_name: string
  title: string; duration_s: number; language: string; summary: string; published: boolean
  filename: string; version: number; size_bytes: number
}
type Artifact = Omit<Listed, "person_name" | "filename" | "version" | "size_bytes"> & {
  sections: { id: string; start_s: number; end_s: number; text: string }[]
  body: string
  filename?: string; mime?: string; version?: number; size_bytes?: number
  versions?: { id: string; version: number; created: string | null }[]
  download?: string
}

const isFile = (a: { kind: string }) => a.kind === "file"
const clock = (s: number) => { const t = Math.round(s); const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = t % 60; return h ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}` : `${m}:${String(sec).padStart(2, "0")}` }
const minutes = (s: number) => s >= 60 ? tr("{0} 分钟", [Math.round(s / 60)]) : tr("{0} 秒", [Math.round(s)])
const bytes = (n: number) => n >= 1 << 20 ? `${(n / (1 << 20)).toFixed(1)} MB` : n >= 1024 ? `${Math.round(n / 1024)} KB` : `${n} B`
const when = (iso: string | null) => stamp(iso)?.toLocaleString(lang === "en" ? "en-US" : "zh-CN", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }) ?? "—"
const nameOf = (a: { kind: string; title: string; filename?: string; created: string | null }) => isFile(a) ? a.filename || tr("文件") : a.title || tr("通话 {0}", [when(a.created)])
const typeOf = (a: { kind: string; filename?: string }) => isFile(a) ? a.filename?.includes(".") ? a.filename.split(".").pop()!.toUpperCase() : tr("文件") : tr("逐字稿")
// A transcript without sections still arrives one turn a line: "[00:10–00:12] speaker_0: text".
const TURN = /^\[(\d[\d:]*)\s*[–-]\s*[\d:]+\]\s*(?:([^:：]{1,40})[:：]\s*)?(.*)$/
const turnsOf = (body: string) => {
  const lines = body.split("\n").filter((l) => l.trim())
  const turns = lines.map((l) => TURN.exec(l))
  return lines.length && turns.every(Boolean) ? turns.map((m) => ({ at: m![1], who: m![2]?.trim() ?? "", text: m![3] })) : null
}
// Core names a language by its ISO 639 code and an unnamed voice "speaker_0": said in words here.
const LANGUAGES: Record<string, string> = { zho: "中文", cmn: "中文", zh: "中文", yue: "粤语", eng: "英语", en: "英语", jpn: "日语", ja: "日语", kor: "韩语", ko: "韩语", fra: "法语", fr: "法语", deu: "德语", de: "德语", spa: "西班牙语", es: "西班牙语" }
const languageName = (code: string) => { const k = code.toLowerCase().split(/[-_]/)[0]; return LANGUAGES[k] ? tr(LANGUAGES[k]) : code }
const speakerName = (who: string) => { const m = /^speaker[_ ]?(\d+)$/i.exec(who); return m ? tr("说话人 {0}", [Number(m[1]) + 1]) : who }
const Aside = ({ children }: { children: React.ReactNode }) => <span className="pr-3 text-xs text-muted-foreground tabular-nums">{children}</span>
const sizeOf = (a: Listed) => isFile(a) ? bytes(a.size_bytes) : a.duration_s ? minutes(a.duration_s) : tr("{0} 字", [a.chars])

export function LiveLibraryPage({ sub }: { sub?: string }) {
  if (sub) return <LiveArtifact key={sub} id={sub} />
  return <LiveLibraryList />
}

function LiveLibraryList() {
  const list = useQuery({ queryKey: ["library"], queryFn: () => api<{ artifacts: Listed[]; total: number }>("/api/artifacts") })
  const all = list.data?.artifacts ?? []
  const [kind, setKind] = useUrlState("kind", "all")
  const [owner, setOwner] = useUrlState("owner", "all")
  // Keyed by person, labelled by name: two people may share a name.
  const owners = [...new Map(all.filter((a) => a.person_id).map((a) => [a.person_id, a.person_name || a.person_id])).entries()]
  const rows = all.filter((a) => (kind === "all" || (kind === "file") === isFile(a)) && (owner === "all" || a.person_id === owner))
  const tools = useListTools(rows, (a) => `${nameOf(a)} ${a.summary}`, byName((a: Listed) => nameOf(a)))
  const paged = usePaged(tools.rows, `${kind}|${owner}|${tools.key}`)
  useListed("library", tools.rows.map((a) => `/library/${a.id}`))
  if (list.error && !list.data) return (
    <LoadError title={tr("资料加载失败")} error={list.error} retry={() => void list.refetch()} />
  )
  return (
    <div className="flex flex-col gap-4">
      <ListToolbar loading={!list.data} value={kind} onValueChange={setKind} tabs={[
        { value: "all", label: tr("全部"), count: all.length },
        { value: "transcript", label: tr("逐字稿"), count: all.filter((a) => !isFile(a)).length },
        { value: "file", label: tr("文件"), count: all.filter(isFile).length },
      ]}>
        <ListIcons>
          <ListSearch value={tools.q} onChange={tools.setQ} label={tr("搜索资料")} />
          {owners.length > 1 && <ListFilterMenu value={owner} onValueChange={setOwner} label={tr("按归属人筛选")} all={tr("全部归属人")} options={owners.map(([id, name]) => ({ value: id, label: name }))} />}
          <ListSort value={tools.sort} onValueChange={tools.setSort} options={byName((a: Listed) => nameOf(a))} />
        </ListIcons>
      </ListToolbar>
      <ActiveFilters items={owner === "all" ? [] : [{ label: `${tr("归属人")}：${owners.find(([id]) => id === owner)?.[1] ?? owner}`, onClear: () => setOwner("all") }]} />
      {!list.data ? <ListSkeleton /> : all.length === 0 ? (
        <PageEmpty icon={<Library />} title={tr("还没有资料")} description={tr("在任意聊天中，让 Stevin 帮你创建内容。")} />
      ) : rows.length === 0 && !tools.searching && owner === "all" ? (
        <PageEmpty icon={<Library />} title={kind === "file" ? tr("还没有文件") : tr("还没有逐字稿")}
          description={tr("在任意聊天中，让 Stevin 帮你创建内容。")} />
      ) : tools.rows.length ? (
        <ListTable>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>{tr("名称")}</TableHead>
              <TableHead className="hidden w-28 sm:table-cell">{tr("时长 / 大小")}</TableHead>
              <TableHead className="w-36 max-sm:hidden">{tr("创建时间")}</TableHead>
              <TableHead className="w-12" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {paged.rows.map((a) => (
              <OpenableTableRow key={a.id} onOpen={() => openDetail("library", a.id)}>
                <TableCell className="max-w-0"><NameCell
                  media={<LogoTile>{isFile(a) ? <FileText /> : <FileAudio />}</LogoTile>}
                  title={nameOf(a)}
                  sub={[typeOf(a), a.person_name].filter(Boolean).join(" · ")}
                  mobileMeta={<span className="tabular-nums">{typeOf(a)} · {when(a.created)}</span>} /></TableCell>
                <TableCell className="hidden tabular-nums sm:table-cell">{sizeOf(a)}</TableCell>
                <TableCell className="text-muted-foreground! tabular-nums max-sm:hidden">{when(a.created)}</TableCell>
                <TableCell>
                  <RowMenu items={[
                    { label: tr("查看详情"), icon: Eye, onSelect: () => openDetail("library", a.id) },
                    ...(isFile(a) ? [{ label: tr("下载"), icon: Download, onSelect: () => { window.location.assign(`/api/artifacts/${encodeURIComponent(a.id)}/download`) } }] : []),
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

function LiveArtifact({ id }: { id: string }) {
  const one = useQuery({ queryKey: ["library", id], queryFn: () => api<Artifact>(`/api/artifacts/${encodeURIComponent(id)}`) })
  const [active, setActive] = React.useState<string | null>(null)
  const refs = React.useRef<Record<string, HTMLDivElement | null>>({})
  const a = one.data
  if (one.error && !a) return (
    <LoadError title={one.error instanceof ApiError && one.error.status === 404 ? tr("找不到这份资料") : tr("资料加载失败")} error={one.error} />
  )
  if (!a) return <DetailSkeleton />
  const file = isFile(a)
  const turns = file || a.sections.length ? null : turnsOf(a.body)
  const name = nameOf(a)
  const copyLink = async () => { try { await navigator.clipboard.writeText(window.location.href); toast(tr("已复制链接")) } catch { toast.error(tr("复制失败，请重试")) } }
  const jump = (sid: string) => { setActive(sid); refs.current[sid]?.scrollIntoView({ behavior: "smooth", block: "center" }); window.setTimeout(() => setActive(null), 1300) }
  return (
    <div className="flex flex-col gap-8">
      <DetailHead
        media={file ? <FileText /> : <FileAudio />}
        title={name}
        meta={<><span>{typeOf(a)}</span><span>{file ? bytes(a.size_bytes ?? 0) : a.duration_s ? minutes(a.duration_s) : tr("{0} 字", [a.chars])}</span></>}
        actions={<>
          {a.download && (!file || a.body) && <Button variant="outline" asChild><a href={a.download} download><Download data-icon="inline-start" />{tr("下载")}</a></Button>}
          <HeadMore><DropdownMenuItem onSelect={() => void copyLink()}><Link2 />{tr("复制链接")}</DropdownMenuItem></HeadMore>
        </>}
      />
      <DetailGrid aside={
        <SidePanel>
          {file && a.filename && <Prop label={tr("文件名")}><span className="break-all">{a.filename}</span></Prop>}
          {!file && a.duration_s > 0 && <Prop label={tr("时长")}><span>{clock(a.duration_s)}</span></Prop>}
          {a.language && <Prop label={tr("语言")}><span>{languageName(a.language)}</span></Prop>}
          <Prop label={tr("创建于")}><span>{when(a.created)}</span></Prop>
          {file && a.versions && a.versions.length > 1 && <Prop label={tr("版本")}>
            {a.versions.map((v) => v.id === a.id
              ? <span key={v.id} className="flex items-center gap-2">v{v.version} · {when(v.created)}<Badge variant="secondary" className="ml-auto bg-background">{tr("当前")}</Badge></span>
              : <a key={v.id} href={`/library/${v.id}`} className="text-muted-foreground hover:underline">v{v.version} · {when(v.created)}</a>)}
          </Prop>}
          {!file && a.sections.length > 1 && <Prop label={tr("章节")}>
            {a.sections.map((s, i) => (
              <Button key={s.id} variant="ghost" size="sm" className="h-auto w-full justify-start gap-2 px-1 py-1 font-normal tabular-nums" onClick={() => jump(s.id)}>
                <span className="font-mono text-xs text-muted-foreground">{String(i + 1).padStart(2, "0")}</span>{clock(s.start_s)}–{clock(s.end_s)}
              </Button>
            ))}
          </Prop>}
        </SidePanel>
      }>
        {a.summary && <Block title={tr("摘要")}><CardContent className="border-t px-5 py-4 text-sm leading-6 whitespace-pre-wrap">{a.summary}</CardContent></Block>}
        {file ? (
          a.body
            ? <Block title={tr("内容")} action={<Aside>{[typeOf(a), bytes(a.size_bytes ?? 0)].join(" · ")}</Aside>}>
              <CardContent className="border-t px-5 py-4">
                <ScrollBox className="max-h-[60vh] rounded-lg bg-sidebar"><pre className="p-4 font-mono text-xs [overflow-wrap:anywhere] whitespace-pre-wrap">{a.body}</pre></ScrollBox>
              </CardContent>
            </Block>
            // A file is read where it opens best: one row to take it from, no empty preview.
            : <Block title={tr("文件")}>
              <CardContent className="flex items-center gap-3 border-t px-5 py-4">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border bg-background text-muted-foreground [&_svg]:size-4"><FileText /></span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-medium">{a.filename || name}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">{[typeOf(a), bytes(a.size_bytes ?? 0)].join(" · ")}</span>
                </span>
                {a.download && <Button asChild><a href={a.download} download><Download data-icon="inline-start" />{tr("下载")}</a></Button>}
              </CardContent>
            </Block>
        ) : (
          <Block title={tr("逐字稿")} action={<Aside>{[a.duration_s ? minutes(a.duration_s) : "", turns ? tr("{0} 段", [turns.length]) : a.sections.length ? tr("{0} 段", [a.sections.length]) : "", tr("{0} 字", [a.chars])].filter(Boolean).join(" · ")}</Aside>}>
            <ScrollBox className="max-h-[70vh] border-t">
            <CardContent className="px-5 py-4">
              {a.sections.length ? <div className="flex flex-col gap-3">
                {a.sections.map((s) => (
                  <div key={s.id} ref={(el) => { refs.current[s.id] = el }} className={cn("flex gap-3 rounded-md transition-colors duration-500", active === s.id && "bg-muted")}>
                    <span className="w-12 shrink-0 font-mono text-xs leading-6 text-muted-foreground tabular-nums">{clock(s.start_s)}</span>
                    <p className="min-w-0 text-sm leading-6 whitespace-pre-wrap">{s.text}</p>
                  </div>
                ))}
              </div> : turns ? <div className="flex flex-col gap-3">
                {turns.map((t, i) => (
                  <div key={i} className="flex gap-3">
                    <span className="w-12 shrink-0 font-mono text-xs leading-6 text-muted-foreground tabular-nums">{t.at}</span>
                    <p className="min-w-0 text-sm leading-6 whitespace-pre-wrap">{t.who && <span className="mr-2 text-xs text-muted-foreground">{speakerName(t.who)}</span>}{t.text}</p>
                  </div>
                ))}
              </div> : <p className="text-sm leading-6 whitespace-pre-wrap">{a.body || tr("这份逐字稿没有内容。")}</p>}
            </CardContent>
            </ScrollBox>
          </Block>
        )}
      </DetailGrid>
    </div>
  )
}
