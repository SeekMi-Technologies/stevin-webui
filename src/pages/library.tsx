import { useState } from "react"
import { Download, FileAudio, FileText, Inbox, Search } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Kbd } from "@/components/ui/kbd"
import { Message, MessageContent, MessageGroup, MessageHeader } from "@/components/ui/message"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { library, transcriptPreview, type LibItem } from "@/data"

export function LibraryPage() {
  const [q, setQ] = useState("")
  const [kind, setKind] = useState("all")
  const [owner, setOwner] = useState("all")
  const [open, setOpen] = useState<LibItem | null>(null)
  const owners = [...new Set(library.map((l) => l.owner))]
  const rows = library.filter(
    (l) => (kind === "all" || l.kind === kind) && (owner === "all" || l.owner === owner) && l.name.toLowerCase().includes(q.toLowerCase()),
  )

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

      <Card className="py-0">
        {rows.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">名称</TableHead>
                <TableHead>类型</TableHead>
                <TableHead className="hidden md:table-cell">归属人</TableHead>
                <TableHead className="hidden sm:table-cell">大小</TableHead>
                <TableHead className="pr-4 text-right">创建时间</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((l) => (
                <TableRow key={l.id} className="cursor-pointer" onClick={() => setOpen(l)}>
                  <TableCell className="pl-4">
                    <div className="flex items-center gap-2">
                      {l.kind === "逐字稿" ? <FileAudio className="size-4 text-muted-foreground" /> : <FileText className="size-4 text-muted-foreground" />}
                      {l.name}
                    </div>
                  </TableCell>
                  <TableCell><Badge variant={l.kind === "逐字稿" ? "secondary" : "outline"}>{l.kind === "逐字稿" ? "通话" : "文件"}</Badge></TableCell>
                  <TableCell className="hidden md:table-cell">{l.owner}</TableCell>
                  <TableCell className="hidden sm:table-cell text-muted-foreground">{l.size}</TableCell>
                  <TableCell className="pr-4 text-right text-muted-foreground tabular-nums">{l.created}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <Empty>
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
      </Card>
      <p className="text-xs text-muted-foreground">当前显示最新 {rows.length} 条，共 {library.length} 条。</p>

      <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent className="sm:max-w-2xl">
          {open && (
            <>
              <DialogHeader>
                <DialogTitle>{open.name}</DialogTitle>
                <DialogDescription>{open.owner} · {open.size} · {open.created}{open.parts ? ` · ${open.parts} 个章节` : ""}</DialogDescription>
              </DialogHeader>
              {open.kind === "逐字稿" ? (
                <ScrollArea className="h-80 rounded-lg border">
                  <MessageGroup className="gap-4 p-4">
                    {transcriptPreview.map((l, i) => (
                      <Message key={i}>
                        <span className="w-10 shrink-0 pt-0.5 font-mono text-xs text-muted-foreground tabular-nums">{l.at}</span>
                        <MessageContent className="gap-1">
                          <MessageHeader className="px-0">{l.who}</MessageHeader>
                          <p className="text-muted-foreground">{l.text}</p>
                        </MessageContent>
                      </Message>
                    ))}
                  </MessageGroup>
                </ScrollArea>
              ) : (
                <Empty className="border">
                  <EmptyHeader>
                    <EmptyMedia variant="icon"><FileText /></EmptyMedia>
                    <EmptyTitle>预览</EmptyTitle>
                    <EmptyDescription>下载后可在电脑上打开。</EmptyDescription>
                  </EmptyHeader>
                </Empty>
              )}
              <DialogFooter>
                <Button variant="outline" onClick={() => setOpen(null)}>关闭</Button>
                <Button><Download data-icon="inline-start" />下载</Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
