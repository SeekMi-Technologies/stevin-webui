import { Toggle } from "@/components/ui/toggle"
import { Check, ChevronRight, CircleHelp, Pencil } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { agentPerms, ASK_LABEL, audit, consolePerms, dataPerms, ROLE_LABEL, ROLES, SCOPE_LABEL, type AskLevel, type Role, type Scope } from "@/data"

// The console's permission table, in shadcn's data-table shape: one bordered box (a hairline,
// the cards' 12px corners, no card padding), a 40-tall head on a muted band, a column per role
// (its ✎ edits that column). The permissions sit in three groups; a group is a 48-tall row on
// a faint band that folds and unfolds wherever it is clicked, counting what each role has.
// A permission is a 48-tall row: its name, its id in mono after it. A cell is a tick (a
// permission), a scope (无 · 本人 · 全部) or an ask level.
type Group = { id: string; title: string; rows: { id: string; label: string; v: Record<Role, unknown> }[]; on: (v: unknown) => boolean; show: (v: unknown) => React.ReactNode }

function GroupRows({ g, open, onToggle }: { g: Group; open: boolean; onToggle: () => void }) {
  return (
    <>
      <TableRow className="h-12 cursor-pointer bg-muted/30 hover:bg-muted/60" onClick={onToggle} aria-expanded={open}>
        <TableCell className="pl-3 font-medium text-foreground">
          <span className="flex items-center gap-2"><ChevronRight className={`size-4 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-90" : ""}`} /><span className="truncate">{g.title}</span></span>
        </TableCell>
        {ROLES.map((r) => <TableCell key={r} className="text-center text-muted-foreground tabular-nums">{g.rows.filter((x) => g.on(x.v[r])).length}/{g.rows.length}</TableCell>)}
      </TableRow>
      {open && g.rows.map((row) => (
        <TableRow key={row.id} className="h-12">
          <TableCell className="pl-9">
            <span className="flex min-w-0 items-baseline gap-2">
              <span className="truncate text-foreground">{row.label}</span>
              <code className="hidden truncate font-mono text-xs text-muted-foreground lg:inline">{row.id}</code>
            </span>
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
  const [auditOpen, setAuditOpen] = useState(false)
  const [openGroups, setOpenGroups] = useState<string[]>(["console"])

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <Toggle variant="default" className="gap-1.5 px-3 font-medium">自定义权限<span className="text-muted-foreground tabular-nums">0</span></Toggle>
        <Tooltip>
          <TooltipTrigger asChild><Button variant="ghost" size="icon" className="ml-auto" aria-label="这页怎么用"><CircleHelp /></Button></TooltipTrigger>
          <TooltipContent className="max-w-72">点角色名旁的笔编辑这一列，改完点「完成」。和默认值不同的格子会着色。</TooltipContent>
        </Tooltip>
      </div>

      <div className="overflow-x-auto rounded-xl border">
        <Table className="min-w-[640px] table-fixed">
          <TableHeader className="bg-muted/50">
            <TableRow className="hover:bg-transparent">
              <TableHead className="h-10 w-[40%] pl-4">权限</TableHead>
              {ROLES.map((r) => (
                <TableHead key={r} className="h-10 text-center">
                  <span className="inline-flex items-center gap-1">{ROLE_LABEL[r]}
                    <Button variant="ghost" size="icon-xs" aria-label={`编辑${ROLE_LABEL[r]}的权限`} onClick={() => toast(`编辑${ROLE_LABEL[r]}的权限`)}><Pencil /></Button>
                  </span>
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {GROUPS.map((g) => <GroupRows key={g.id} g={g} open={openGroups.includes(g.id)} onToggle={() => setOpenGroups((o) => (o.includes(g.id) ? o.filter((x) => x !== g.id) : [...o, g.id]))} />)}
          </TableBody>
        </Table>
      </div>

      {/* Recent changes: the same box and the same 48-tall folding row as a group above, the
          whole row the trigger; the changes are 40-tall lines under it. */}
      <Collapsible open={auditOpen} onOpenChange={setAuditOpen} className="overflow-hidden rounded-xl border">
        <CollapsibleTrigger className="flex h-12 w-full items-center gap-2 bg-muted/30 pr-4 pl-3 text-left text-sm font-medium hover:bg-muted/60">
          <ChevronRight className={`size-4 shrink-0 text-muted-foreground transition-transform ${auditOpen ? "rotate-90" : ""}`} />
          最近的改动
          <span className="ml-auto text-xs font-normal text-muted-foreground tabular-nums">{audit.length} 条</span>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <ul className="divide-y border-t">
            {audit.map((a, i) => (
              <li key={i} className="flex h-10 items-center gap-2 pr-4 pl-9 text-sm">
                <span className="shrink-0 text-foreground">{a.who}</span>
                <span className="truncate text-muted-foreground">{a.what}</span>
                {a.to && <Badge variant="outline" className="shrink-0">{a.to}</Badge>}
                <span className="ml-auto shrink-0 text-xs text-muted-foreground tabular-nums">{a.at}</span>
              </li>
            ))}
          </ul>
        </CollapsibleContent>
      </Collapsible>
    </div>
  )
}
