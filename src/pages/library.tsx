import { useDemo } from "@/demo"
import { toast } from "sonner"
import { FillerRows, FilterSelect, ListTable, ListToolbar, NameCell, NoMatch, RowMenu, TablePager, usePaged } from "@/components/page-table"
import { useState } from "react"
import { Download, FileAudio, FileText, Library, Link2 } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Message, MessageContent, MessageGroup, MessageHeader } from "@/components/ui/message"
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { library, transcriptPreview, type LibItem } from "@/data"
import { announceSaved, DetailGrid, DetailHead, EditActions, FactsCard, HeadEdit, HeadMore, openDetail } from "@/components/detail"
import { DropdownMenuItem } from "@/components/ui/dropdown-menu"
import { Textarea } from "@/components/ui/textarea"
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Item, ItemActions, ItemContent, ItemGroup, ItemTitle } from "@/components/ui/item"
import { tr } from "@/i18n"

export function LibraryPage({ sub }: { sub?: string }) {
  const { fresh } = useDemo()
  const all = fresh ? [] : library
  const [kind, setKind] = useState("all")
  const [owner, setOwner] = useState("all")
  const shown = sub ? all.find((l) => String(l.id) === sub) : undefined
  const owners = [...new Set(all.map((l) => l.owner))]
  const rows = all.filter(
    (l) => (kind === "all" || l.kind === kind) && (owner === "all" || l.owner === owner),
  )

  const paged = usePaged(rows, `${kind}|${owner}`)
  if (shown) return <LibraryDetail key={shown.id} l={shown} />
  if (all.length === 0) return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyMedia variant="icon"><Library /></EmptyMedia>
        <EmptyTitle>{tr("资料库还是空的")}</EmptyTitle>
        <EmptyDescription>{tr("实时对话的录音和逐字稿、Stevin 做出来的文件，都会自动存到这里。")}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent><Button size="sm" variant="outline" asChild><a href="#live">{tr("开始一次实时对话")}</a></Button></EmptyContent>
    </Empty>
  )
  return (
    <div className="flex flex-col gap-4">
      <ListToolbar value={kind} onValueChange={setKind} tabs={[
        { value: "all", label: tr("全部"), count: all.length },
        { value: tr("逐字稿"), label: tr("逐字稿"), count: all.filter((l) => l.kind === tr("逐字稿")).length },
        { value: tr("文件"), label: tr("文件"), count: all.filter((l) => l.kind === tr("文件")).length },
      ]}>
        <FilterSelect value={owner} onValueChange={setOwner} label={tr("归属人")} all={tr("全部归属人")} options={owners.map((o) => ({ value: o, label: o }))} />
      </ListToolbar>

      {rows.length ? (
          <ListTable>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>{tr("名称")}</TableHead>
                <TableHead className="hidden w-24 md:table-cell">{tr("类型")}</TableHead>
                <TableHead className="hidden w-28 sm:table-cell">{tr("大小")}</TableHead>
                <TableHead className="w-36">{tr("创建时间")}</TableHead>
                <TableHead className="w-12" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {paged.rows.map((l) => (
                <TableRow key={l.id} className="cursor-pointer" onClick={() => openDetail("library", l.id)}>
                  <TableCell className="max-w-0">
                    <NameCell icon={l.kind === tr("逐字稿") ? <FileAudio /> : <FileText />} title={l.name} sub={`${l.owner} · ${l.kind === tr("逐字稿") ? tr("通话录音") : tr("文件")}`} />
                  </TableCell>
                  <TableCell className="hidden md:table-cell"><Badge variant="outline">{l.kind === tr("逐字稿") ? tr("逐字稿") : tr("文件")}</Badge></TableCell>
                  <TableCell className="hidden sm:table-cell tabular-nums">{l.size}</TableCell>
                  <TableCell className="text-muted-foreground! tabular-nums">{l.created}</TableCell>
                  <TableCell>
                    <RowMenu items={[
                      { label: tr("查看详情"), onSelect: () => openDetail("library", l.id) },
                      ...(l.kind === tr("逐字稿") ? [] : [{ label: tr("下载"), onSelect: () => toast(tr("开始下载 {0}", [l.name])) }]),
                    ]} />
                  </TableCell>
                </TableRow>
              ))}
              <FillerRows paged={paged} cols={5} />
            </TableBody>
          </ListTable>
        ) : <NoMatch onClear={() => { setKind("all"); setOwner("all") }} />}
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

function LibraryDetail({ l }: { l: LibItem }) {
  const isRec = l.kind === tr("逐字稿")
  const speakers = [...new Set(transcriptPreview.map((t) => t.who))]
  const [edit, setEdit] = useState<{ name: string; summary: string } | null>(null)
  const saveEdit = () => {
    if (!edit || !edit.name.trim()) return
    const name = edit.name.trim()
    // A file keeps its extension even if the new name drops it.
    const kept = !isRec && !name.includes(".") && l.name.includes(".") ? `${name}.${l.name.split(".").pop()}` : name
    Object.assign(l, { name: kept, summary: edit.summary.trim() || SUMMARY })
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
        meta={<><span>{isRec ? tr("逐字稿") : ext(l.name)}</span><span>{l.owner}</span><span>{l.size}</span><span>{l.created}</span></>}
        actions={edit ? <EditActions onCancel={() => setEdit(null)} onSave={saveEdit} disabled={!edit.name.trim()} /> : <>
          <HeadEdit onClick={() => setEdit({ name: l.name, summary: l.summary ?? SUMMARY })} />
          <HeadMore>
            {!isRec && <DropdownMenuItem onSelect={() => toast(tr("开始下载 {0}", [l.name]))}><Download />{tr("下载")}</DropdownMenuItem>}
            <DropdownMenuItem onSelect={() => toast(tr("已复制链接"))}><Link2 />{tr("复制链接")}</DropdownMenuItem>
          </HeadMore>
        </>}
      />
      {isRec ? (
        <DetailGrid aside={<>
          <Card>
            <CardHeader><CardTitle>{tr("章节")}</CardTitle><CardAction className="flex h-5.5 items-center"><span className="text-xs text-muted-foreground tabular-nums">{tr("{0} 段|章节", [l.parts])}</span></CardAction></CardHeader>
            <CardContent>
              <ItemGroup>
                {Array.from({ length: l.parts ?? 1 }, (_, i) => (
                  <Item key={i} size="xs" asChild>
                    <a href={`#library/${l.id}`}>
                      <ItemContent><ItemTitle className="font-normal tabular-nums"><span className="font-mono text-muted-foreground">{String(i + 1).padStart(2, "0")}</span>{`${String(i * 7).padStart(2, "0")}:00–${String(i * 7 + 7).padStart(2, "0")}:00`}</ItemTitle></ItemContent>
                      <ItemActions className="text-xs text-muted-foreground tabular-nums">{tr("{0} 段话", [8 + ((i * 5) % 9)])}</ItemActions>
                    </a>
                  </Item>
                ))}
              </ItemGroup>
            </CardContent>
          </Card>
          <FactsCard title={tr("说话人")} rows={speakers.map((w) => [w, tr("{0} 段", [transcriptPreview.filter((t) => t.who === w).length])])} />
        </>}>
          <Card>
            <CardHeader><CardTitle>{tr("摘要")}</CardTitle></CardHeader>
            <CardContent className="text-text-secondary">
              {edit ? <Textarea value={edit.summary} onChange={(e) => setEdit({ ...edit, summary: e.target.value })} aria-label={tr("摘要")} className="min-h-28 text-foreground" /> : l.summary ?? SUMMARY}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>{tr("逐字稿")}</CardTitle></CardHeader>
            <CardContent>
              <MessageGroup className="gap-4">
                {transcriptPreview.map((t, i) => (
                  <Message key={i}>
                    <span className="w-10 shrink-0 pt-0.5 font-mono text-xs text-muted-foreground tabular-nums">{t.at}</span>
                    <MessageContent className="gap-1">
                      <MessageHeader className="px-0">{t.who}</MessageHeader>
                      <p className="text-text-secondary">{t.text}</p>
                    </MessageContent>
                  </Message>
                ))}
              </MessageGroup>
            </CardContent>
          </Card>
        </DetailGrid>
      ) : (
        <DetailGrid aside={<>
          <FactsCard title={tr("详情")} rows={[
            [tr("文件名"), <span className="font-mono text-xs break-all">{l.name}</span>],
            [tr("类型"), ext(l.name)],
            [tr("版本"), "v2"],
            [tr("大小"), l.size],
            [tr("归属人"), l.owner],
            [tr("创建于"), l.created],
          ]} />
          <Card>
            <CardHeader><CardTitle>{tr("版本")}</CardTitle></CardHeader>
            <CardContent>
              <ItemGroup>
                <Item size="xs"><ItemContent><ItemTitle className="font-normal">v2 · {l.created}</ItemTitle></ItemContent><ItemActions><Badge variant="secondary">{tr("当前")}</Badge></ItemActions></Item>
                <Item size="xs" asChild><a href={`#library/${l.id}`}><ItemContent><ItemTitle className="font-normal text-text-secondary">{tr("v1 · 10月20日 09:12")}</ItemTitle></ItemContent></a></Item>
              </ItemGroup>
            </CardContent>
          </Card>
        </>}>
          <Card>
            <CardHeader><CardTitle>{tr("预览")}</CardTitle></CardHeader>
            <CardContent>
              <Empty className="border border-dashed">
                <EmptyHeader>
                  <EmptyMedia variant="icon"><FileText /></EmptyMedia>
                  <EmptyTitle>{tr("{0} 文件", [ext(l.name)])}</EmptyTitle>
                  <EmptyDescription>{tr("这种格式不能在浏览器里预览，下载后在电脑上打开。")}</EmptyDescription>
                </EmptyHeader>
                <EmptyContent><Button size="sm" variant="outline" onClick={() => toast(tr("开始下载 {0}", [l.name]))}><Download data-icon="inline-start" />{tr("下载")}</Button></EmptyContent>
              </Empty>
            </CardContent>
          </Card>
        </DetailGrid>
      )}
    </div>
  )
}
