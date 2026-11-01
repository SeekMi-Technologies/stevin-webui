import { useState } from "react"
import { Ellipsis, RotateCw, Search } from "lucide-react"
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
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { StatusBadge } from "@/components/status"
import { people as seed, ROLE_LABEL, ROLES, type Role } from "@/data"

type Person = (typeof seed)[number]
const ACCOUNT = { active: { tone: "ok", label: "可登录" }, disabled: { tone: "bad", label: "已停用" }, none: { tone: "idle", label: "未开账号" } } as const

export function PeoplePage() {
  const [items, setItems] = useState(seed)
  const [q, setQ] = useState("")
  const [role, setRole] = useState("all")
  const [acct, setAcct] = useState("all")
  const [syncing, setSyncing] = useState(false)
  const [disabling, setDisabling] = useState<Person | null>(null)
  const rows = items.filter(
    (p) =>
      (role === "all" || p.role === role) &&
      (acct === "all" || (acct === "account" ? p.account !== "none" : p.account === "none")) &&
      (p.name + p.email + p.dept).toLowerCase().includes(q.toLowerCase()),
  )
  const update = (email: string, patch: Partial<Person>) => setItems((all) => all.map((p) => (p.email === email ? { ...p, ...patch } : p)))
  const sync = () => {
    setSyncing(true)
    setTimeout(() => { setSyncing(false); toast("通讯录已同步", { description: "新增 0 人，更新 2 人" }) }, 1200)
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <InputGroup className="w-full sm:w-64">
          <InputGroupInput data-search value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜索成员" />
          <InputGroupAddon><Search /></InputGroupAddon>
        </InputGroup>
        <Select value={role} onValueChange={setRole}>
          <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">全部角色</SelectItem>
            {ROLES.map((r) => <SelectItem key={r} value={r}>{ROLE_LABEL[r]}</SelectItem>)}
          </SelectContent>
        </Select>
        <ToggleGroup type="single" variant="outline" value={acct} onValueChange={(v) => v && setAcct(v)}>
          <ToggleGroupItem value="all" className="px-3">全部</ToggleGroupItem>
          <ToggleGroupItem value="account" className="px-3">可登录</ToggleGroupItem>
          <ToggleGroupItem value="roster" className="px-3">仅通讯录</ToggleGroupItem>
        </ToggleGroup>
        <Button variant="outline" className="ml-auto" disabled={syncing} onClick={sync}>
          {syncing ? <Spinner data-icon="inline-start" /> : <RotateCw data-icon="inline-start" />}
          {syncing ? "同步中…" : "同步通讯录"}
        </Button>
      </div>

      <Card className="py-0">
        {rows.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">成员</TableHead>
                <TableHead className="hidden md:table-cell">部门</TableHead>
                <TableHead>角色</TableHead>
                <TableHead>状态</TableHead>
                <TableHead className="w-12 pr-4" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((p) => (
                <TableRow key={p.email}>
                  <TableCell className="pl-4">
                    <div className="flex items-center gap-3">
                      <Avatar size="sm"><AvatarFallback>{p.name.slice(0, 1)}</AvatarFallback></Avatar>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">{p.name}{p.role === "owner" && <Badge variant="secondary">拥有者</Badge>}</div>
                        <div className="truncate text-xs text-muted-foreground">{p.email} · {p.ids ? `${p.ids} 个身份` : "无飞书身份"}</div>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="hidden md:table-cell text-muted-foreground">{p.dept}</TableCell>
                  <TableCell>
                    <Select value={p.role} disabled={p.role === "owner"} onValueChange={(v) => { update(p.email, { role: v as Role }); toast(`${p.name} 的角色已改为${ROLE_LABEL[v as Role]}`) }}>
                      <SelectTrigger size="sm" className="w-24"><SelectValue /></SelectTrigger>
                      <SelectContent>{ROLES.map((r) => <SelectItem key={r} value={r} disabled={r === "owner"}>{ROLE_LABEL[r]}</SelectItem>)}</SelectContent>
                    </Select>
                  </TableCell>
                  <TableCell><StatusBadge tone={ACCOUNT[p.account].tone}>{ACCOUNT[p.account].label}</StatusBadge></TableCell>
                  <TableCell className="pr-4">
                    <DropdownMenu>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label="更多操作"><Ellipsis /></Button></DropdownMenuTrigger>
                        </TooltipTrigger>
                        <TooltipContent>更多操作</TooltipContent>
                      </Tooltip>
                      <DropdownMenuContent align="end">
                        {p.account === "none" ? (
                          <DropdownMenuItem onClick={() => { update(p.email, { account: "active" }); toast(`已在飞书发送 ${p.email} 和临时密码`) }}>开账号</DropdownMenuItem>
                        ) : (
                          <>
                            <DropdownMenuItem onClick={() => toast("已重发密码")}>重发密码</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => { navigator.clipboard?.writeText(p.email); toast("已复制") }}>复制邮箱</DropdownMenuItem>
                            <DropdownMenuSeparator />
                            {p.account === "active" ? (
                              <DropdownMenuItem variant="destructive" disabled={p.role === "owner"} onClick={() => setDisabling(p)}>停用</DropdownMenuItem>
                            ) : (
                              <DropdownMenuItem onClick={() => update(p.email, { account: "active" })}>启用</DropdownMenuItem>
                            )}
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>没有符合筛选条件的成员</EmptyTitle>
              <EmptyDescription>换个关键词，或者清除筛选再试。</EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}
      </Card>

      <AlertDialog open={!!disabling} onOpenChange={(o) => !o && setDisabling(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>停用 {disabling?.name} 的账号？</AlertDialogTitle>
            <AlertDialogDescription>对方会立即退出所有设备，之后无法登录控制台。飞书里仍然可以跟 Stevin 对话。随时可以再启用。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => { update(disabling!.email, { account: "disabled" }); toast(`已停用 ${disabling!.name}`); setDisabling(null) }}>停用</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
