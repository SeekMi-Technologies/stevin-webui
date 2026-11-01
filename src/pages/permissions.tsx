import { Toggle } from "@/components/ui/toggle"
import { Check, ChevronRight, CircleHelp, Pencil } from "lucide-react"
import { useState } from "react"
import { ChevronDown, History, Search } from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Item, ItemActions, ItemContent, ItemGroup, ItemSeparator, ItemTitle } from "@/components/ui/item"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { agentPerms, ASK_LABEL, audit, consolePerms, dataPerms, ROLE_LABEL, ROLES, SCOPE_LABEL, type AskLevel, type Role, type Scope } from "@/data"

// The console's permission table: one box, a column per role (its ✎ edits that column), the
// permissions in three groups that fold, each group's row counting what a role has. A cell
// is a tick (a permission), a scope (无 · 本人 · 全部) or an ask level.
type Group = { id: string; title: string; rows: { id: string; label: string; v: Record<Role, unknown> }[]; on: (v: unknown) => boolean; show: (v: unknown) => React.ReactNode }

function GroupRows({ g, q, open, onToggle }: { g: Group; q: string; open: boolean; onToggle: () => void }) {
  const rows = g.rows.filter((r) => (r.label + r.id).toLowerCase().includes(q.toLowerCase()))
  if (!rows.length) return null
  return (
    <>
      <TableRow className="cursor-pointer" onClick={onToggle}>
        <TableCell className="pl-4 font-medium text-foreground">
          <span className="flex items-center gap-2"><ChevronRight className={`size-4 text-muted-foreground transition-transform ${open ? "rotate-90" : ""}`} />{g.title}</span>
        </TableCell>
        {ROLES.map((r) => <TableCell key={r} className="text-center tabular-nums">{g.rows.filter((x) => g.on(x.v[r])).length}/{g.rows.length}</TableCell>)}
      </TableRow>
      {open && rows.map((row) => (
        <TableRow key={row.id}>
          <TableCell className="pl-10">
            <div className="text-foreground">{row.label}</div>
            <code className="font-mono text-xs text-muted-foreground">{row.id}</code>
          </TableCell>
          {ROLES.map((r) => <TableCell key={r} className="text-center">{g.show(row.v[r])}</TableCell>)}
        </TableRow>
      ))}
    </>
  )
}

const GROUPS: Group[] = [
  { id: "console", title: "控制台", rows: consolePerms, on: (v) => v === true, show: (v) => (v ? <Check className="mx-auto size-4" /> : null) },
  { id: "agent", title: "Agent 在对话中可自行决定的范围", rows: agentPerms, on: (v) => v !== "ask", show: (v) => <span className="text-xs">{ASK_LABEL[v as AskLevel]}</span> },
  { id: "data", title: "数据与 Agent", rows: dataPerms, on: (v) => v !== "none", show: (v) => <span className="text-xs">{SCOPE_LABEL[v as Scope]}</span> },
]

export function PermissionsPage() {
  const [q, setQ] = useState("")
  const [auditOpen, setAuditOpen] = useState(false)
  const [openGroups, setOpenGroups] = useState<string[]>(["console"])
  const any = [...consolePerms, ...dataPerms, ...agentPerms].some((r) => (r.label + r.id).toLowerCase().includes(q.toLowerCase()))

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <InputGroup className="w-full sm:w-70">
          <InputGroupInput data-search value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜索权限" />
          <InputGroupAddon><Search /></InputGroupAddon>
        </InputGroup>
        <Toggle variant="default" className="gap-1.5 px-3 font-medium">自定义权限<span className="text-muted-foreground tabular-nums">0</span></Toggle>
        <Tooltip>
          <TooltipTrigger asChild><Button variant="ghost" size="icon" className="ml-auto" aria-label="这页怎么用"><CircleHelp /></Button></TooltipTrigger>
          <TooltipContent className="max-w-72">点角色名旁的笔编辑这一列，改完点「完成」。和默认值不同的格子会着色。</TooltipContent>
        </Tooltip>
      </div>

      {!any ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyTitle>没有匹配的权限</EmptyTitle>
            <EmptyDescription>试试权限的中文名或者 id，比如 data:write。</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <Card className="py-0">
          <Table className="min-w-[640px] table-fixed">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-[40%] pl-4">权限</TableHead>
                {ROLES.map((r) => (
                  <TableHead key={r} className="text-center">
                    <span className="inline-flex items-center gap-1">{ROLE_LABEL[r]}
                      <Button variant="ghost" size="icon-xs" aria-label={`编辑${ROLE_LABEL[r]}的权限`} onClick={() => toast(`编辑${ROLE_LABEL[r]}的权限`)}><Pencil /></Button>
                    </span>
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {GROUPS.map((g) => <GroupRows key={g.id} g={g} q={q} open={q !== "" || openGroups.includes(g.id)} onToggle={() => setOpenGroups((o) => (o.includes(g.id) ? o.filter((x) => x !== g.id) : [...o, g.id]))} />)}
            </TableBody>
          </Table>
        </Card>
      )}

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
