import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ListTable, LogoTile, NameCell, RowMenu } from "@/components/page-table"
import { useEffect, useState } from "react"
import { Plus, Search, Server } from "lucide-react"
import { toast } from "sonner"

import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { StatusBadge } from "@/components/status"
import { mcpCatalog, mcpInstalled } from "@/data"

export function McpsPage() {
  const [installed, setInstalled] = useState(mcpInstalled)
  const [q, setQ] = useState("")
  const [custom, setCustom] = useState(false)
  const [removing, setRemoving] = useState<(typeof mcpInstalled)[number] | null>(null)
  useEffect(() => {
    const on = () => setCustom(true)
    window.addEventListener("hl:new-mcp", on)
    return () => window.removeEventListener("hl:new-mcp", on)
  }, [])
  const catalog = mcpCatalog.filter((m) => !installed.some((i) => i.id === m.id) && (m.name + m.desc).toLowerCase().includes(q.toLowerCase()))

  return (
    <Tabs defaultValue="yours" className="gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <TabsList>
          <TabsTrigger value="yours" className="gap-1.5 px-3">已接入<span className="text-muted-foreground tabular-nums">{installed.length}</span></TabsTrigger>
          <TabsTrigger value="catalog" className="px-3">可接入</TabsTrigger>
        </TabsList>
      </div>

      <TabsContent value="yours" className="flex flex-col gap-4">
        {installed.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon"><Server /></EmptyMedia>
              <EmptyTitle>还没有安装 MCP</EmptyTitle>
              <EmptyDescription>去「可接入」里找一个。</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ListTable>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-full">服务</TableHead>
                <TableHead className="hidden md:table-cell">来源</TableHead>
                <TableHead className="hidden sm:table-cell">状态</TableHead>
                <TableHead className="w-8" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {installed.map((m) => (
                <TableRow key={m.id} className="cursor-pointer" onClick={() => toast(`打开 ${m.name} 的详情`)}>
                  <TableCell className="max-w-0"><NameCell media={<LogoTile>{m.name.slice(0, 1)}</LogoTile>} title={m.name} sub={m.desc} /></TableCell>
                  <TableCell className="hidden md:table-cell">{m.source}</TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <div className="flex items-center gap-1">
                      {m.connected ? <StatusBadge tone="ok">已连接</StatusBadge> : <StatusBadge tone="warn">未连接</StatusBadge>}
                      <Badge variant="secondary" className="tabular-nums">{m.enabled}/{m.tools} 工具</Badge>
                    </div>
                  </TableCell>
                  <TableCell>
                    <RowMenu items={[
                      { label: "查看详情", onSelect: () => toast(`打开 ${m.name} 的详情`) },
                      { label: "选择工具" },
                      { label: m.connected ? "重新连接" : "连接" },
                      "separator",
                      { label: "卸载", destructive: true, onSelect: () => setRemoving(m) },
                    ]} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </ListTable>
        )}
      </TabsContent>

      <TabsContent value="catalog" className="flex flex-col gap-4">
        <InputGroup className="w-full sm:w-72">
          <InputGroupInput data-search value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜索 MCP 服务" />
          <InputGroupAddon><Search /></InputGroupAddon>
        </InputGroup>
        <ListTable>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="w-full">服务</TableHead>
              <TableHead className="hidden md:table-cell">工具</TableHead>
              <TableHead />
              <TableHead className="w-8" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {catalog.map((m) => (
              <TableRow key={m.id} className="cursor-pointer" onClick={() => toast(`打开 ${m.name} 的详情`)}>
                <TableCell className="max-w-0"><NameCell media={<LogoTile>{m.name.slice(0, 1)}</LogoTile>} title={m.name} sub={m.desc} /></TableCell>
                <TableCell className="hidden md:table-cell tabular-nums">{m.tools} 个</TableCell>
                <TableCell onClick={(e) => e.stopPropagation()}>
                  <Button size="icon" variant="outline" aria-label={`安装 ${m.name}`} onClick={() => { setInstalled((a) => [...a, { ...m, source: "托管", enabled: 0, connected: false }]); toast(`已安装 ${m.name}`, { description: "连接账号并审核工具后才会开放。" }) }}><Plus /></Button>
                </TableCell>
                <TableCell><RowMenu items={[{ label: "查看详情", onSelect: () => toast(`打开 ${m.name} 的详情`) }]} /></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </ListTable>
      </TabsContent>

      <AlertDialog open={!!removing} onOpenChange={(o) => !o && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>卸载 {removing?.name}？</AlertDialogTitle>
            <AlertDialogDescription>它的 {removing?.tools} 个工具会立刻对 Agent 关闭，已授权的账号连接也会撤销。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => { setInstalled((a) => a.filter((x) => x.id !== removing!.id)); toast(`已卸载 ${removing!.name}`); setRemoving(null) }}>卸载</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={custom} onOpenChange={setCustom}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Server className="size-4" />添加自定义 MCP</DialogTitle>
            <DialogDescription>按地址注册一个服务器。安装只是记录选择，在连接并审核工具之前不会开放任何工具。</DialogDescription>
          </DialogHeader>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="m-name">名称</FieldLabel>
              <Input id="m-name" placeholder="内部 CRM" />
            </Field>
            <Field>
              <FieldLabel htmlFor="m-url">服务器地址</FieldLabel>
              <Input id="m-url" type="url" placeholder="https://mcp.example.com/sse" className="font-mono" />
              <FieldDescription>支持 SSE 和 Streamable HTTP。</FieldDescription>
            </Field>
          </FieldGroup>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCustom(false)}>取消</Button>
            <Button onClick={() => { setCustom(false); toast("已注册，等待安装") }}>注册</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Tabs>
  )
}
