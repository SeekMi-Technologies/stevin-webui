import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { GHOST_SELECT, ListTable, NameCell, RowMenu } from "@/components/page-table"
import { useEffect, useState } from "react"
import { Search } from "lucide-react"
import { toast } from "sonner"

import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { StatusBadge } from "@/components/status"
import { people as seed, ROLE_LABEL, ROLES, type Role } from "@/data"

type Person = (typeof seed)[number]
const ACCOUNT = { active: { tone: "ok", label: "可登录" }, disabled: { tone: "bad", label: "已停用" }, none: { tone: "idle", label: "未开账号" } } as const

export function PeoplePage() {
  const [items, setItems] = useState(seed)
  const [q, setQ] = useState("")
  const [role, setRole] = useState("all")
  const [acct, setAcct] = useState("all")
  const [disabling, setDisabling] = useState<Person | null>(null)
  const rows = items.filter(
    (p) =>
      (role === "all" || p.role === role) &&
      (acct === "all" || (acct === "account" ? p.account !== "none" : p.account === "none")) &&
      (p.name + p.email + p.dept).toLowerCase().includes(q.toLowerCase()),
  )
  const update = (email: string, patch: Partial<Person>) => setItems((all) => all.map((p) => (p.email === email ? { ...p, ...patch } : p)))
  useEffect(() => {
    const on = () => toast("已导出成员列表", { description: "members.csv" })
    window.addEventListener("hl:export-people", on)
    return () => window.removeEventListener("hl:export-people", on)
  }, [])

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Tabs value={acct} onValueChange={setAcct}>
          <TabsList>
            {[["all", "全部", items.length], ["account", "可登录", items.filter((p) => p.account !== "none").length], ["roster", "仅通讯录", items.filter((p) => p.account === "none").length]].map(([v, l, n]) => (
              <TabsTrigger key={v} value={String(v)} className="gap-1.5 px-3">{l}<span className="text-muted-foreground tabular-nums">{n}</span></TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <Select value={role} onValueChange={setRole}>
          <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">全部角色</SelectItem>
            {ROLES.map((r) => <SelectItem key={r} value={r}>{ROLE_LABEL[r]}</SelectItem>)}
          </SelectContent>
        </Select>
        <InputGroup className="w-full sm:ml-auto sm:w-70">
          <InputGroupInput data-search value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜索成员" />
          <InputGroupAddon><Search /></InputGroupAddon>
        </InputGroup>
      </div>

      {rows.length ? (
          <ListTable>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-full">成员</TableHead>
                <TableHead>状态</TableHead>
                <TableHead className="hidden sm:table-cell">角色</TableHead>
                <TableHead className="hidden md:table-cell">渠道身份</TableHead>
                <TableHead className="w-8" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((p) => (
                <TableRow key={p.email}>
                  <TableCell className="max-w-0">
                    <NameCell media={<Avatar><AvatarFallback>{p.name.slice(0, 1)}</AvatarFallback></Avatar>} title={p.name}
                      badge={p.role === "owner" && <Badge variant="secondary">拥有者</Badge>}
                      sub={p.email} />
                  </TableCell>
                  <TableCell><StatusBadge tone={ACCOUNT[p.account].tone}>{ACCOUNT[p.account].label}</StatusBadge></TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <Select value={p.role} disabled={p.role === "owner"} onValueChange={(v) => { update(p.email, { role: v as Role }); toast(`${p.name} 的角色已改为${ROLE_LABEL[v as Role]}`) }}>
                      <SelectTrigger size="sm" className={`-ml-2.5 text-text-secondary ${GHOST_SELECT}`}><SelectValue /></SelectTrigger>
                      <SelectContent>{ROLES.map((r) => <SelectItem key={r} value={r} disabled={r === "owner"}>{ROLE_LABEL[r]}</SelectItem>)}</SelectContent>
                    </Select>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">{p.ids ? `${p.ids} 个身份` : "无飞书身份"}</TableCell>
                  <TableCell>
                    <RowMenu items={[
                      { label: "复制邮箱", onSelect: () => { navigator.clipboard?.writeText(p.email); toast("已复制") } },
                      "separator",
                      ...(p.account === "none"
                        ? [{ label: "开账号", onSelect: () => { update(p.email, { account: "active" }); toast(`已在飞书发送 ${p.email} 和临时密码`) } }]
                        : [
                            { label: "重发密码", onSelect: () => toast("已重发密码") },
                            p.account === "active"
                              ? { label: "停用", destructive: true, disabled: p.role === "owner", onSelect: () => setDisabling(p) }
                              : { label: "启用", onSelect: () => update(p.email, { account: "active" }) },
                          ]),
                    ]} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </ListTable>
        ) : (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>没有符合筛选条件的成员</EmptyTitle>
              <EmptyDescription>换个关键词，或者清除筛选再试。</EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}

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
