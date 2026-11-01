import { useState } from "react"
import { ChevronDown, History, Search } from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Item, ItemActions, ItemContent, ItemGroup, ItemSeparator, ItemTitle } from "@/components/ui/item"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { agentPerms, ASK_LABEL, audit, consolePerms, dataPerms, ROLE_LABEL, ROLES, SCOPE_LABEL, type AskLevel, type Role, type Scope } from "@/data"

function Matrix<T>({ title, hint, rows, q, cell }: { title: string; hint: string; rows: { id: string; label: string; v: Record<Role, T> }[]; q: string; cell: (row: string, role: Role, v: T) => React.ReactNode }) {
  const shown = rows.filter((r) => (r.label + r.id).toLowerCase().includes(q.toLowerCase()))
  if (!shown.length) return null
  return (
    <Card className="gap-0 pb-0">
      <CardHeader className="pb-4">
        <CardTitle>{title}</CardTitle>
        <CardDescription>{hint}</CardDescription>
      </CardHeader>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-4">权限</TableHead>
            {ROLES.map((r) => (
              <TableHead key={r} className="w-36">
                {r === "owner" ? (
                  <Tooltip>
                    <TooltipTrigger className="cursor-help underline decoration-dotted underline-offset-4">{ROLE_LABEL[r]}</TooltipTrigger>
                    <TooltipContent>所有者拥有全部权限，不能修改</TooltipContent>
                  </Tooltip>
                ) : ROLE_LABEL[r]}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {shown.map((row) => (
            <TableRow key={row.id}>
              <TableCell className="pl-4">
                <div>{row.label}</div>
                <code className="font-mono text-xs text-muted-foreground">{row.id}</code>
              </TableCell>
              {ROLES.map((r) => <TableCell key={r}>{cell(row.id, r, row.v[r])}</TableCell>)}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  )
}

export function PermissionsPage() {
  const [q, setQ] = useState("")
  const [auditOpen, setAuditOpen] = useState(false)
  const saved = () => toast("已保存")
  const any = [...consolePerms, ...dataPerms, ...agentPerms].some((r) => (r.label + r.id).toLowerCase().includes(q.toLowerCase()))

  return (
    <div className="flex flex-col gap-4">
      <InputGroup className="w-full sm:w-72">
        <InputGroupInput data-search value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜索权限" />
        <InputGroupAddon><Search /></InputGroupAddon>
      </InputGroup>

      {!any && (
        <Card>
          <Empty>
            <EmptyHeader>
              <EmptyTitle>没有匹配的权限</EmptyTitle>
              <EmptyDescription>试试权限的中文名或者 id，比如 data:write。</EmptyDescription>
            </EmptyHeader>
          </Empty>
        </Card>
      )}

      <Matrix title="控制台" hint="控制台的各个页面，以及能在上面改什么" rows={consolePerms} q={q}
        cell={(_, r, v: boolean) => <Checkbox defaultChecked={v} disabled={r === "owner"} onCheckedChange={saved} aria-label="开启" />} />

      <Matrix title="数据与 Agent" hint="数据权限按范围授予：无 · 本人 · 全部" rows={dataPerms} q={q}
        cell={(_, r, v: Scope) => (
          <ToggleGroup type="single" variant="outline" size="sm" spacing={0} defaultValue={v} disabled={r === "owner"} onValueChange={(x) => x && saved()}>
            {(["none", "own", "all"] as Scope[]).map((s) => <ToggleGroupItem key={s} value={s} className="px-2">{SCOPE_LABEL[s]}</ToggleGroupItem>)}
          </ToggleGroup>
        )} />

      <Matrix title="Agent 在对话中可自行决定的范围" hint="这几档只决定要不要弹确认卡；能不能做由上面的权限决定" rows={agentPerms} q={q}
        cell={(_, r, v: AskLevel) => (
          <Select defaultValue={v} disabled={r === "owner" && v === "ask"} onValueChange={saved}>
            <SelectTrigger size="sm" className="w-32"><SelectValue /></SelectTrigger>
            <SelectContent>{(Object.keys(ASK_LABEL) as AskLevel[]).map((k) => <SelectItem key={k} value={k}>{ASK_LABEL[k]}</SelectItem>)}</SelectContent>
          </Select>
        )} />

      <Collapsible open={auditOpen} onOpenChange={setAuditOpen}>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><History className="size-4" />最近的改动</CardTitle>
            <CardAction className="flex items-center gap-2">
              <Badge variant="secondary">{audit.length} 条变更</Badge>
              <CollapsibleTrigger asChild>
                <Button variant="ghost" size="icon-sm" aria-label={auditOpen ? "折叠" : "展开"}><ChevronDown className={auditOpen ? "" : "-rotate-90"} /></Button>
              </CollapsibleTrigger>
            </CardAction>
          </CardHeader>
          <CollapsibleContent>
            <CardContent>
              <ItemGroup className="gap-0">
                {audit.map((a, i) => (
                  <div key={i}>
                    {i > 0 && <ItemSeparator className="my-0" />}
                    <Item size="xs">
                      <ItemContent>
                        <ItemTitle className="font-normal"><span>{a.who}</span><span className="text-muted-foreground">{a.what}</span>{a.to && <> <Badge variant="outline">{a.to}</Badge></>}</ItemTitle>
                      </ItemContent>
                      <ItemActions><span className="text-xs text-muted-foreground tabular-nums">{a.at}</span></ItemActions>
                    </Item>
                  </div>
                ))}
              </ItemGroup>
            </CardContent>
          </CollapsibleContent>
        </Card>
      </Collapsible>
    </div>
  )
}
