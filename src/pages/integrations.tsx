import { useState } from "react"
import { BookOpen, ChartColumn, Code, ExternalLink, GitBranch, Globe, MessageSquare, Package } from "lucide-react"
import { toast } from "sonner"

import { Alert, AlertDescription } from "@/components/ui/alert"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { StatusBadge } from "@/components/status"
import { integrations as seed, type Integration } from "@/data"

const ICON = { message: MessageSquare, git: GitBranch, chart: ChartColumn, book: BookOpen, globe: Globe, code: Code, package: Package }
const STATUS = {
  connected: { tone: "ok", label: "已连接" },
  off: { tone: "idle", label: "未连接" },
  error: { tone: "bad", label: "连接异常" },
  deprecated: { tone: "warn", label: "已弃用" },
} as const

export function IntegrationsPage() {
  const [items, setItems] = useState(seed)
  const [connecting, setConnecting] = useState<Integration | null>(null)
  const set = (id: string, status: Integration["status"]) => setItems((all) => all.map((i) => (i.id === id ? { ...i, status } : i)))

  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {items.map((i) => {
        const Icon = ICON[i.icon]
        const s = STATUS[i.status]
        return (
          <Card key={i.id}>
            <CardHeader>
              <div className="mb-2 flex size-9 items-center justify-center rounded-lg bg-muted"><Icon className="size-4" /></div>
              <CardTitle>{i.name}</CardTitle>
              <CardAction><StatusBadge tone={s.tone}>{s.label}</StatusBadge></CardAction>
              <CardDescription className="line-clamp-3 min-h-[3lh]">{i.desc}</CardDescription>
            </CardHeader>
            <CardFooter className="mt-auto justify-between border-t">
              <span className="text-xs text-muted-foreground">{i.caps} 项能力</span>
              {i.status === "off" ? (
                <Button size="sm" onClick={() => setConnecting(i)}>连接</Button>
              ) : i.status === "error" ? (
                <Button size="sm" variant="outline" onClick={() => setConnecting(i)}>重新连接</Button>
              ) : (
                <AlertDialog>
                  <AlertDialogTrigger asChild><Button size="sm" variant="ghost">断开连接</Button></AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>断开 {i.name}？</AlertDialogTitle>
                      <AlertDialogDescription>断开后 Stevin 不再能用它的 {i.caps} 项能力，依赖它的自动化会暂停。凭据会从服务器删除。</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>取消</AlertDialogCancel>
                      <AlertDialogAction variant="destructive" onClick={() => { set(i.id, "off"); toast(`已断开 ${i.name}`) }}>断开连接</AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              )}
            </CardFooter>
          </Card>
        )
      })}

      <Dialog open={!!connecting} onOpenChange={(o) => !o && setConnecting(null)}>
        <DialogContent>
          {connecting && (
            <>
              <DialogHeader>
                <DialogTitle>连接 {connecting.name}</DialogTitle>
                <DialogDescription>{connecting.desc}</DialogDescription>
              </DialogHeader>
              {connecting.id === "lark" && (
                <Alert><AlertDescription>这个工作区已经连了飞书。飞书和 Lark 只能留一个——要换的话请先断开飞书。</AlertDescription></Alert>
              )}
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="c-id">App ID</FieldLabel>
                  <Input id="c-id" placeholder="cli_…" autoComplete="off" />
                </Field>
                <Field>
                  <FieldLabel htmlFor="c-secret">App Secret</FieldLabel>
                  <Input id="c-secret" type="password" placeholder="来自开发者后台" autoComplete="new-password" />
                  <FieldDescription>只保存在服务器上，永远不会回传到浏览器。</FieldDescription>
                </Field>
                <Button variant="link" className="w-fit px-0">还没有应用？创建一个<ExternalLink data-icon="inline-end" /></Button>
              </FieldGroup>
              <DialogFooter>
                <Button variant="outline" onClick={() => setConnecting(null)}>取消</Button>
                <Button onClick={() => { set(connecting.id, "connected"); setConnecting(null); toast(`${connecting.name} 已连接`) }}>连接</Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
