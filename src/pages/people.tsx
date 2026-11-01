import { MenuSelect } from "@/components/menu-select"
import { FillerRows, FilterSelect, ListTable, ListToolbar, NameCell, NoMatch, RowMenu, TablePager, usePaged } from "@/components/page-table"
import { useEffect, useState } from "react"
import { toast } from "sonner"

import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { StatusBadge } from "@/components/status"
import { people as seed, ROLE_LABEL, ROLES, type Role } from "@/data"
import { tr } from "@/i18n"

type Person = (typeof seed)[number]
const ACCOUNT = { active: { tone: "ok", label: tr("可登录") }, disabled: { tone: "bad", label: tr("已停用") }, none: { tone: "idle", label: tr("未开账号") } } as const

export function PeoplePage() {
  const [items, setItems] = useState(seed)
  const [role, setRole] = useState("all")
  const [acct, setAcct] = useState("all")
  const [disabling, setDisabling] = useState<Person | null>(null)
  const rows = items.filter(
    (p) =>
      (role === "all" || p.role === role) &&
      (acct === "all" || (acct === "account" ? p.account !== "none" : p.account === "none"))
  )
  const paged = usePaged(rows, `${acct}|${role}`)
  const update = (email: string, patch: Partial<Person>) => setItems((all) => all.map((p) => (p.email === email ? { ...p, ...patch } : p)))
  useEffect(() => {
    const on = () => toast(tr("已导出成员列表"), { description: "members.csv" })
    window.addEventListener("hl:export-people", on)
    return () => window.removeEventListener("hl:export-people", on)
  }, [])

  return (
    <div className="flex flex-col gap-4">
      <ListToolbar value={acct} onValueChange={setAcct} tabs={[
        { value: "all", label: tr("全部"), count: items.length },
        { value: "account", label: tr("可登录"), count: items.filter((p) => p.account !== "none").length },
        { value: "roster", label: tr("仅通讯录"), count: items.filter((p) => p.account === "none").length },
      ]}>
        <FilterSelect value={role} onValueChange={setRole} label={tr("角色")} all={tr("全部角色")} options={ROLES.map((r) => ({ value: r, label: ROLE_LABEL[r] }))} />
      </ListToolbar>

      {rows.length ? (
          <ListTable>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>{tr("成员")}</TableHead>
                <TableHead className="w-28">{tr("状态")}</TableHead>
                <TableHead className="hidden w-28 sm:table-cell">{tr("角色")}</TableHead>
                <TableHead className="hidden w-28 md:table-cell">{tr("渠道身份")}</TableHead>
                <TableHead className="w-12" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {paged.rows.map((p) => (
                <TableRow key={p.email}>
                  <TableCell className="max-w-0">
                    <NameCell media={<Avatar><AvatarFallback>{p.name.slice(0, 1)}</AvatarFallback></Avatar>} title={p.name}
                      badge={p.role === "owner" && <Badge variant="secondary">{tr("拥有者")}</Badge>}
                      sub={p.email} />
                  </TableCell>
                  <TableCell><StatusBadge tone={ACCOUNT[p.account].tone}>{ACCOUNT[p.account].label}</StatusBadge></TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <MenuSelect size="sm" value={p.role} disabled={p.role === "owner"} label={tr("{0} 的角色", [p.name])}
                      onValueChange={(v) => { update(p.email, { role: v as Role }); toast(tr("{0} 的角色已改为{1}", [p.name, ROLE_LABEL[v as Role]])) }}
                      options={ROLES.map((r) => ({ value: r, label: ROLE_LABEL[r], disabled: r === "owner" }))} />
                  </TableCell>
                  <TableCell className="hidden md:table-cell">{p.ids ? tr("{0} 个身份", [p.ids]) : tr("无飞书身份")}</TableCell>
                  <TableCell>
                    <RowMenu items={[
                      { label: tr("复制邮箱"), onSelect: () => { navigator.clipboard?.writeText(p.email); toast(tr("已复制")) } },
                      "separator",
                      ...(p.account === "none"
                        ? [{ label: tr("开账号"), onSelect: () => { update(p.email, { account: "active" }); toast(tr("已在飞书发送 {0} 和临时密码", [p.email])) } }]
                        : [
                            { label: tr("重发密码"), onSelect: () => toast(tr("已重发密码")) },
                            p.account === "active"
                              ? { label: tr("停用"), destructive: true, disabled: p.role === "owner", onSelect: () => setDisabling(p) }
                              : { label: tr("启用"), onSelect: () => update(p.email, { account: "active" }) },
                          ]),
                    ]} />
                  </TableCell>
                </TableRow>
              ))}
              <FillerRows paged={paged} cols={5} />
            </TableBody>
          </ListTable>
        ) : <NoMatch onClear={() => { setAcct("all"); setRole("all") }} />}
      <TablePager paged={paged} />

      <AlertDialog open={!!disabling} onOpenChange={(o) => !o && setDisabling(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tr("停用 {0} 的账号？", [disabling?.name])}</AlertDialogTitle>
            <AlertDialogDescription>{tr("对方会立即退出所有设备，之后无法登录控制台。飞书里仍然可以跟 Stevin 对话。随时可以再启用。")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tr("取消")}</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => { update(disabling!.email, { account: "disabled" }); toast(tr("已停用 {0}", [disabling!.name])); setDisabling(null) }}>{tr("停用")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
