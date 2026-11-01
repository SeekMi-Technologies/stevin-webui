import { useState } from "react"
import { Ellipsis, Plus, Search, Server } from "lucide-react"
import { toast } from "sonner"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Progress } from "@/components/ui/progress"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { StatusBadge } from "@/components/status"
import { mcpCatalog, mcpInstalled } from "@/data"

export function McpsPage() {
  const [installed, setInstalled] = useState(mcpInstalled)
  const [q, setQ] = useState("")
  const [custom, setCustom] = useState(false)
  const [removing, setRemoving] = useState<(typeof mcpInstalled)[number] | null>(null)
  const catalog = mcpCatalog.filter((m) => !installed.some((i) => i.id === m.id) && (m.name + m.desc).toLowerCase().includes(q.toLowerCase()))

  return (
    <Tabs defaultValue="yours" className="gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <TabsList>
          <TabsTrigger value="yours">已安装 <Badge variant="secondary">{installed.length}</Badge></TabsTrigger>
          <TabsTrigger value="catalog">可接入</TabsTrigger>
        </TabsList>
        <Button variant="outline" onClick={() => setCustom(true)}><Plus data-icon="inline-start" />添加自定义 MCP</Button>
      </div>

      <TabsContent value="yours" className="grid gap-4 md:grid-cols-2">
        {installed.length === 0 && (
          <Empty className="md:col-span-2 border">
            <EmptyHeader>
              <EmptyMedia variant="icon"><Server /></EmptyMedia>
              <EmptyTitle>还没有安装 MCP</EmptyTitle>
              <EmptyDescription>去「可接入」里找一个。</EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}
        {installed.map((m) => (
          <Card key={m.id}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">{m.name}<Badge variant="outline">{m.source}</Badge></CardTitle>
              <CardDescription className="truncate">{m.desc}</CardDescription>
              <CardAction>
                <DropdownMenu>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label="更多操作"><Ellipsis /></Button></DropdownMenuTrigger>
                    </TooltipTrigger>
                    <TooltipContent>更多操作</TooltipContent>
                  </Tooltip>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem>选择工具</DropdownMenuItem>
                    <DropdownMenuItem>{m.connected ? "重新连接" : "连接"}</DropdownMenuItem>
                    <DropdownMenuItem>文档</DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive" onClick={() => setRemoving(m)}>卸载</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </CardAction>
            </CardHeader>
            <CardFooter className="flex-col items-stretch gap-2 border-t">
              <div className="flex items-center justify-between text-xs">
                {m.connected ? <StatusBadge tone="ok">已连接</StatusBadge> : <StatusBadge tone="warn">未连接 — Agent 无法访问</StatusBadge>}
                <span className="text-muted-foreground tabular-nums">已启用 {m.enabled}/{m.tools} 个工具</span>
              </div>
              <Progress value={(m.enabled / m.tools) * 100} />
            </CardFooter>
          </Card>
        ))}
      </TabsContent>

      <TabsContent value="catalog" className="flex flex-col gap-4">
        <InputGroup className="w-full sm:w-72">
          <InputGroupInput data-search value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜索 MCP 服务" />
          <InputGroupAddon><Search /></InputGroupAddon>
        </InputGroup>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {catalog.map((m) => (
            <Card key={m.id} size="sm">
              <CardHeader>
                <CardTitle>{m.name}</CardTitle>
                <CardDescription>{m.desc}</CardDescription>
                <CardAction>
                  <Button size="sm" variant="outline" onClick={() => { setInstalled((a) => [...a, { ...m, source: "托管", enabled: 0, connected: false }]); toast(`已安装 ${m.name}`, { description: "连接账号并审核工具后才会开放。" }) }}>安装</Button>
                </CardAction>
              </CardHeader>
              <CardFooter className="text-xs text-muted-foreground">{m.tools} 个工具</CardFooter>
            </Card>
          ))}
        </div>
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
