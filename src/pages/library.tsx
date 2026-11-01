import { toast } from "sonner"
import { ListTable, NameCell, RowMenu } from "@/components/page-table"
import { useState } from "react"
import { Download, FileAudio, FileText, Inbox, Search } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Kbd } from "@/components/ui/kbd"
import { Message, MessageContent, MessageGroup, MessageHeader } from "@/components/ui/message"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { library, transcriptPreview, type LibItem } from "@/data"
import { DetailGrid, DetailHead, FactsCard, openDetail } from "@/components/detail"
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Item, ItemActions, ItemContent, ItemGroup, ItemTitle } from "@/components/ui/item"

export function LibraryPage({ sub }: { sub?: string }) {
  const [q, setQ] = useState("")
  const [kind, setKind] = useState("all")
  const [owner, setOwner] = useState("all")
  const shown = sub ? library.find((l) => String(l.id) === sub) : undefined
  const owners = [...new Set(library.map((l) => l.owner))]
  const rows = library.filter(
    (l) => (kind === "all" || l.kind === kind) && (owner === "all" || l.owner === owner) && l.name.toLowerCase().includes(q.toLowerCase()),
  )

  if (shown) return <LibraryDetail l={shown} />
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Tabs value={kind} onValueChange={setKind}>
          <TabsList>
            <TabsTrigger value="all">全部</TabsTrigger>
            <TabsTrigger value="逐字稿">逐字稿</TabsTrigger>
            <TabsTrigger value="文件">文件</TabsTrigger>
          </TabsList>
        </Tabs>
        <InputGroup className="ml-auto w-full sm:w-64">
          <InputGroupInput data-search value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜索资料库" />
          <InputGroupAddon><Search /></InputGroupAddon>
          <InputGroupAddon align="inline-end"><Kbd>/</Kbd></InputGroupAddon>
        </InputGroup>
        <Select value={owner} onValueChange={setOwner}>
          <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">全部归属人</SelectItem>
            {owners.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {rows.length ? (
          <ListTable>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-full">名称</TableHead>
                <TableHead className="hidden md:table-cell">类型</TableHead>
                <TableHead className="hidden sm:table-cell">大小</TableHead>
                <TableHead>创建时间</TableHead>
                <TableHead className="w-8" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((l) => (
                <TableRow key={l.id} className="cursor-pointer" onClick={() => openDetail("library", l.id)}>
                  <TableCell className="max-w-0">
                    <NameCell icon={l.kind === "逐字稿" ? <FileAudio /> : <FileText />} title={l.name} sub={`${l.owner} · ${l.kind === "逐字稿" ? "通话录音" : "文件"}`} />
                  </TableCell>
                  <TableCell className="hidden md:table-cell"><Badge variant="outline">{l.kind === "逐字稿" ? "逐字稿" : "文件"}</Badge></TableCell>
                  <TableCell className="hidden sm:table-cell tabular-nums">{l.size}</TableCell>
                  <TableCell className="text-muted-foreground! tabular-nums">{l.created}</TableCell>
                  <TableCell>
                    <RowMenu items={[
                      { label: "查看详情", onSelect: () => openDetail("library", l.id) },
                      ...(l.kind === "逐字稿" ? [] : [{ label: "下载", onSelect: () => toast(`开始下载 ${l.name}`) }]),
                    ]} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </ListTable>
        ) : (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon"><Inbox /></EmptyMedia>
              <EmptyTitle>没有匹配的内容</EmptyTitle>
              <EmptyDescription>换个关键词，或者清除筛选再试。</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button variant="outline" size="sm" onClick={() => { setQ(""); setKind("all"); setOwner("all") }}>清除筛选</Button>
            </EmptyContent>
          </Empty>
        )}
      <p className="text-xs text-muted-foreground">当前显示最新 {rows.length} 条，共 {library.length} 条。</p>

    </div>
  )
}

const ext = (name: string) => name.split(".").pop()?.toUpperCase() ?? "文件"

// A file's or a recording's own page (#library/1), as the console's reader. A recording: its
// summary and the transcript, with its parts and speakers at the side. A file: its preview,
// with the details and the versions at the side, and Download in the head.
function LibraryDetail({ l }: { l: LibItem }) {
  const isRec = l.kind === "逐字稿"
  const speakers = [...new Set(transcriptPreview.map((t) => t.who))]
  return (
    <div className="flex flex-col gap-8">
      <DetailHead
        media={isRec ? <FileAudio /> : <FileText />}
        title={l.name}
        badge={<Badge variant="outline">{isRec ? "逐字稿" : ext(l.name)}</Badge>}
        meta={<><span>{l.owner}</span><span>{l.size}</span><span>{l.created}</span></>}
        actions={!isRec && <Button size="sm" variant="outline" onClick={() => toast(`开始下载 ${l.name}`)}><Download data-icon="inline-start" />下载</Button>}
      />
      {isRec ? (
        <DetailGrid aside={<>
          <Card>
            <CardHeader><CardTitle>章节</CardTitle><CardAction><span className="text-xs text-muted-foreground tabular-nums">{l.parts} 段</span></CardAction></CardHeader>
            <CardContent>
              <ItemGroup>
                {Array.from({ length: l.parts ?? 1 }, (_, i) => (
                  <Item key={i} size="xs" asChild>
                    <a href={`#library/${l.id}`}>
                      <ItemContent><ItemTitle className="font-normal tabular-nums"><span className="font-mono text-muted-foreground">{String(i + 1).padStart(2, "0")}</span>{`${String(i * 7).padStart(2, "0")}:00–${String(i * 7 + 7).padStart(2, "0")}:00`}</ItemTitle></ItemContent>
                      <ItemActions className="text-xs text-muted-foreground tabular-nums">{8 + ((i * 5) % 9)} 段话</ItemActions>
                    </a>
                  </Item>
                ))}
              </ItemGroup>
            </CardContent>
          </Card>
          <FactsCard title="说话人" rows={speakers.map((w) => [w, `${transcriptPreview.filter((t) => t.who === w).length} 段`])} />
        </>}>
          <Card>
            <CardHeader><CardTitle>摘要</CardTitle></CardHeader>
            <CardContent className="text-text-secondary">确定 11 月 8 日凌晨做数据迁移，预计 3 小时、期间只读；回滚靠全量快照加增量日志，20 分钟内完成。会后由林晓雨把迁移和回滚文档发给星河科技。</CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>逐字稿</CardTitle></CardHeader>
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
          <FactsCard title="详情" rows={[
            ["文件名", <span className="font-mono text-xs break-all">{l.name}</span>],
            ["类型", ext(l.name)],
            ["版本", "v2"],
            ["大小", l.size],
            ["归属人", l.owner],
            ["创建于", l.created],
          ]} />
          <Card>
            <CardHeader><CardTitle>版本</CardTitle></CardHeader>
            <CardContent>
              <ItemGroup>
                <Item size="xs"><ItemContent><ItemTitle className="font-normal">v2 · {l.created}</ItemTitle></ItemContent><ItemActions><Badge variant="secondary">当前</Badge></ItemActions></Item>
                <Item size="xs" asChild><a href={`#library/${l.id}`}><ItemContent><ItemTitle className="font-normal text-text-secondary">v1 · 10月20日 09:12</ItemTitle></ItemContent></a></Item>
              </ItemGroup>
            </CardContent>
          </Card>
        </>}>
          <Card>
            <CardHeader><CardTitle>预览</CardTitle></CardHeader>
            <CardContent>
              <Empty className="border border-dashed">
                <EmptyHeader>
                  <EmptyMedia variant="icon"><FileText /></EmptyMedia>
                  <EmptyTitle>{ext(l.name)} 文件</EmptyTitle>
                  <EmptyDescription>这种格式不能在浏览器里预览，下载后在电脑上打开。</EmptyDescription>
                </EmptyHeader>
                <EmptyContent><Button size="sm" variant="outline" onClick={() => toast(`开始下载 ${l.name}`)}><Download data-icon="inline-start" />下载</Button></EmptyContent>
              </Empty>
            </CardContent>
          </Card>
        </DetailGrid>
      )}
    </div>
  )
}
