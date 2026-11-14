// The library on core's data (console/routers/library.py): every transcript and saved file the
// signed-in person may read, under the same scope the agent reads them with. Artifacts are
// immutable, so there is nothing to edit: a transcript reads (summary, its sections or its
// text), a file downloads (GET /api/artifacts/{id}/download), each version its own row.
import * as React from "react"
import { useQuery } from "@tanstack/react-query"
import { CircleAlert, Download, Eye, FileAudio, FileText, Library, Link2, RotateCw } from "lucide-react"
import { toast } from "sonner"

import { DetailGrid, DetailHead, HeadMore, openDetail, Prop, SidePanel } from "@/components/detail"
import { ActiveFilters, byName, FillerRows, ListFilterMenu, ListIcons, ListSearch, ListSort, ListTable, ListToolbar, LogoTile, NameCell, NoMatch, OpenableTableRow, PageEmpty, RowMenu, TablePager, useListTools, usePaged } from "@/components/page-table"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { DropdownMenuItem } from "@/components/ui/dropdown-menu"
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { lang, tr } from "@/i18n"
import { api, ApiError } from "@/lib/api"
import { stamp } from "@/lib/tasks"
import { cn } from "@/lib/utils"
import { ListSkeleton } from "@/components/page-table"
import { DetailSkeleton } from "@/components/detail"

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

const errorText = (e: unknown) => e instanceof ApiError && typeof e.detail === "string" ? e.detail : tr("请求失败，请重试")
const isFile = (a: { kind: string }) => a.kind === "file"
const clock = (s: number) => { const t = Math.round(s); const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = t % 60; return h ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}` : `${m}:${String(sec).padStart(2, "0")}` }
const minutes = (s: number) => s >= 60 ? tr("{0} 分钟", [Math.round(s / 60)]) : tr("{0} 秒", [Math.round(s)])
const bytes = (n: number) => n >= 1 << 20 ? `${(n / (1 << 20)).toFixed(1)} MB` : n >= 1024 ? `${Math.round(n / 1024)} KB` : `${n} B`
const when = (iso: string | null) => stamp(iso)?.toLocaleString(lang === "en" ? "en-US" : "zh-CN", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }) ?? "—"
const nameOf = (a: { kind: string; title: string; filename?: string; created: string | null }) => isFile(a) ? a.filename || tr("文件") : a.title || tr("通话 {0}", [when(a.created)])
const sizeOf = (a: Listed) => isFile(a) ? bytes(a.size_bytes) : a.duration_s ? minutes(a.duration_s) : tr("{0} 字", [a.chars])

export function LiveLibraryPage({ sub }: { sub?: string }) {
  if (sub) return <LiveArtifact key={sub} id={sub} />
  return <LiveLibraryList />
}

function LiveLibraryList() {
  const list = useQuery({ queryKey: ["library"], queryFn: () => api<{ artifacts: Listed[]; total: number }>("/api/artifacts") })
  const all = list.data?.artifacts ?? []
  const [kind, setKind] = React.useState("all")
  const [owner, setOwner] = React.useState("all")
  // Keyed by person, labelled by name: two people may share a name.
  const owners = [...new Map(all.filter((a) => a.person_id).map((a) => [a.person_id, a.person_name || a.person_id])).entries()]
  const rows = all.filter((a) => (kind === "all" || (kind === "file") === isFile(a)) && (owner === "all" || a.person_id === owner))
  const tools = useListTools(rows, (a) => `${nameOf(a)} ${a.summary}`, byName((a: Listed) => nameOf(a)))
  const paged = usePaged(tools.rows, `${kind}|${owner}|${tools.key}`)
  if (list.error && !list.data) return (
    <Alert variant="destructive">
      <CircleAlert />
      <AlertTitle>{tr("资料加载失败")}</AlertTitle>
      <AlertDescription>{errorText(list.error)}</AlertDescription>
      <Button variant="outline" size="sm" className="col-start-2 mt-2 w-fit" onClick={() => void list.refetch()}><RotateCw data-icon="inline-start" />{tr("重试")}</Button>
    </Alert>
  )
  return (
    <div className="flex flex-col gap-4">
      <ListToolbar value={kind} onValueChange={setKind} tabs={[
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
      ) : tools.rows.length ? (
        <ListTable>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>{tr("名称")}</TableHead>
              <TableHead className="hidden w-28 sm:table-cell">{tr("时长 / 大小")}</TableHead>
              <TableHead className="w-36">{tr("创建时间")}</TableHead>
              <TableHead className="w-12" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {paged.rows.map((a) => (
              <OpenableTableRow key={a.id} onOpen={() => openDetail("library", a.id)}>
                <TableCell className="max-w-0"><NameCell media={<LogoTile>{isFile(a) ? <FileText /> : <FileAudio />}</LogoTile>} title={nameOf(a)} sub={a.person_name || undefined} /></TableCell>
                <TableCell className="hidden tabular-nums sm:table-cell">{sizeOf(a)}</TableCell>
                <TableCell className="text-muted-foreground! tabular-nums">{when(a.created)}</TableCell>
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
    <Alert variant="destructive">
      <CircleAlert />
      <AlertTitle>{one.error instanceof ApiError && one.error.status === 404 ? tr("找不到这份资料") : tr("资料加载失败")}</AlertTitle>
      <AlertDescription>{errorText(one.error)}</AlertDescription>
    </Alert>
  )
  if (!a) return <DetailSkeleton />
  const file = isFile(a)
  const name = nameOf(a)
  const copyLink = async () => { try { await navigator.clipboard.writeText(window.location.href); toast(tr("已复制链接")) } catch { toast.error(tr("复制失败，请重试")) } }
  const jump = (sid: string) => { setActive(sid); refs.current[sid]?.scrollIntoView({ behavior: "smooth", block: "center" }); window.setTimeout(() => setActive(null), 1300) }
  return (
    <div className="flex flex-col gap-8">
      <DetailHead
        media={file ? <FileText /> : <FileAudio />}
        title={name}
        meta={<><span>{file ? (a.filename?.split(".").pop()?.toUpperCase() ?? tr("文件")) : tr("逐字稿")}</span><span>{file ? bytes(a.size_bytes ?? 0) : a.duration_s ? minutes(a.duration_s) : tr("{0} 字", [a.chars])}</span></>}
        actions={<>
          {a.download && <Button variant="outline" asChild><a href={a.download} download><Download data-icon="inline-start" />{tr("下载")}</a></Button>}
          <HeadMore><DropdownMenuItem onSelect={() => void copyLink()}><Link2 />{tr("复制链接")}</DropdownMenuItem></HeadMore>
        </>}
      />
      <DetailGrid aside={
        <SidePanel>
          {file && a.filename && <Prop label={tr("文件名")}><span className="font-mono text-xs break-all">{a.filename}</span></Prop>}
          {!file && a.duration_s > 0 && <Prop label={tr("时长")}><span>{clock(a.duration_s)}</span></Prop>}
          {a.language && <Prop label={tr("语言")}><span>{a.language}</span></Prop>}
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
        {a.summary && <Card><CardHeader><CardTitle>{tr("摘要")}</CardTitle></CardHeader><CardContent className="whitespace-pre-wrap text-text-secondary">{a.summary}</CardContent></Card>}
        {file ? (
          <Card>
            <CardHeader><CardTitle>{tr("预览")}</CardTitle></CardHeader>
            <CardContent>
              {a.body ? <pre className="max-h-[60vh] overflow-auto rounded-lg bg-sidebar p-4 font-mono text-xs whitespace-pre-wrap">{a.body}</pre>
                : <PageEmpty compact icon={<FileText />} title={tr("{0} 文件", [a.filename?.split(".").pop()?.toUpperCase() ?? ""])} description={tr("暂不支持预览，请下载后查看。")}>
                  {a.download && <Button variant="secondary" asChild><a href={a.download} download><Download data-icon="inline-start" />{tr("下载")}</a></Button>}
                </PageEmpty>}
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader><CardTitle>{tr("逐字稿")}</CardTitle></CardHeader>
            <CardContent>
              {a.sections.length ? <div className="flex flex-col gap-4">
                {a.sections.map((s) => (
                  <div key={s.id} ref={(el) => { refs.current[s.id] = el }} className={cn("flex gap-3 rounded-md p-1 transition-colors duration-500", active === s.id && "bg-muted")}>
                    <span className="w-12 shrink-0 font-mono text-xs leading-5 text-muted-foreground tabular-nums">{clock(s.start_s)}</span>
                    <p className="min-w-0 text-sm whitespace-pre-wrap text-text-secondary">{s.text}</p>
                  </div>
                ))}
              </div> : <p className="text-sm whitespace-pre-wrap text-text-secondary">{a.body || tr("这份逐字稿没有内容。")}</p>}
            </CardContent>
          </Card>
        )}
      </DetailGrid>
    </div>
  )
}
