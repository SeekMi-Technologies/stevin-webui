import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Button } from "@/components/ui/button"
import { StatusBadge } from "@/components/status"
import type React from "react"
import { FillerRows, ListTable, ListToolbar, LogoTile, NameCell, NoMatch, RowMenu, TablePager, usePaged } from "@/components/page-table"
import { useState } from "react"
import { ChevronDown, Lightbulb, ShieldCheck } from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Item, ItemContent, ItemGroup, ItemTitle } from "@/components/ui/item"
import { Switch } from "@/components/ui/switch"
import { skills as seed } from "@/data"
import { DetailGrid, DetailHead, openDetail } from "@/components/detail"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"

export function SkillsPage({ sub }: { sub?: string }) {
  const [items, setItems] = useState(seed)
  const [view, setView] = useState("all")
  const toggle = (id: string, on: boolean) => setItems((all) => all.map((s) => (s.id === id ? { ...s, on } : s)))
  const shown = sub ? items.find((s) => s.id === sub) : undefined
  const rows = items.filter((s) => (view === "all" || (view === "on") === s.on))
  const paged = usePaged(rows, view)
  if (shown) return <SkillDetail s={shown} onToggle={(on) => toggle(shown.id, on)} />

  return (
    <div className="flex flex-col gap-4">
      <ListToolbar value={view} onValueChange={setView} tabs={[
        { value: "all", label: "全部", count: items.length },
        { value: "on", label: "已启用", count: items.filter((s) => s.on).length },
        { value: "off", label: "已关闭", count: items.filter((s) => !s.on).length },
      ]} />
      {rows.length ? (
        <ListTable>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>名称</TableHead>
              <TableHead className="hidden w-20 md:table-cell">权限</TableHead>
              <TableHead className="w-24">状态</TableHead>
              <TableHead className="w-12" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {paged.rows.map((s) => (
              <TableRow key={s.id} className="cursor-pointer" onClick={() => openDetail("skills", s.id)}>
                <TableCell className="max-w-0">
                  <NameCell media={<LogoTile><Lightbulb /></LogoTile>} title={s.name} sub={s.what} />
                </TableCell>
                <TableCell className="hidden md:table-cell tabular-nums">{s.perms > 0 ? `${s.perms} 项` : "—"}</TableCell>
                <TableCell>{s.on ? <StatusBadge tone="ok">已启用</StatusBadge> : <StatusBadge tone="idle">已关闭</StatusBadge>}</TableCell>
                <TableCell>
                  <RowMenu items={[
                    { label: "查看详情", onSelect: () => openDetail("skills", s.id) },
                    { label: s.on ? "关闭" : "启用", onSelect: () => toggle(s.id, !s.on) },
                  ]} />
                </TableCell>
              </TableRow>
            ))}
            <FillerRows paged={paged} cols={4} />
          </TableBody>
        </ListTable>
      ) : <NoMatch onClear={() => setView("all")} />}
      <TablePager paged={paged} />
    </div>
  )
}

type Skill = (typeof seed)[number]

// A folding card: its title (and a note) is the trigger, the chevron at the right.
function FoldCard({ title, note, defaultOpen, children }: { title: React.ReactNode; note?: string; defaultOpen?: boolean; children: React.ReactNode }) {
  return (
    <Collapsible defaultOpen={defaultOpen} asChild>
      <Card>
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          {note && <CardDescription>{note}</CardDescription>}
          <CardAction className="flex h-5.5 items-center">
            <CollapsibleTrigger asChild>
              <Button variant="ghost" size="icon-sm" className="group/fold" aria-label="展开或折叠"><ChevronDown className="transition-transform group-data-[state=closed]/fold:-rotate-90" /></Button>
            </CollapsibleTrigger>
          </CardAction>
        </CardHeader>
        <CollapsibleContent><CardContent>{children}</CardContent></CollapsibleContent>
      </Card>
    </Collapsible>
  )
}

// A skill's own page (#skills/meeting-notes), as the console's: its tile and name, on or off
// with the switch beside it; what it does, its full instructions and references folding;
// the Feishu data it reads at the side.
function SkillDetail({ s, onToggle }: { s: Skill; onToggle: (on: boolean) => void }) {
  return (
    <div className="flex flex-col gap-8">
      <DetailHead
        media={<Lightbulb className={s.on ? "" : "text-muted-foreground"} />}
        title={s.name}
        badge={s.on ? <StatusBadge tone="ok">已启用</StatusBadge> : <StatusBadge tone="idle">已关闭</StatusBadge>}
        meta={<><span className="font-mono">{s.id}</span>{s.perms > 0 && <span>{s.perms} 项权限</span>}{s.refs > 0 && <span>{s.refs} 份补充资料</span>}</>}
        actions={<Switch checked={s.on} onCheckedChange={onToggle} aria-label={`启用或关闭 ${s.name}`} />}
      />
      {!s.on && (
        <Alert>
          <AlertTitle>本工作区已关闭</AlertTitle>
          <AlertDescription>有技能管理权限的人打开之前，Stevin 不会用这个技能。</AlertDescription>
        </Alert>
      )}
      <DetailGrid aside={
        <Card>
          <CardHeader>
            <CardTitle>会访问的飞书数据</CardTitle>
            {s.access.length > 0 && <CardDescription>用这个技能时，Stevin 会按这些权限读写。</CardDescription>}
          </CardHeader>
          <CardContent>
            {s.access.length ? (
              <div className="flex flex-wrap gap-1.5">{s.access.map((a) => <Badge key={a} variant="outline"><ShieldCheck />{a}</Badge>)}</div>
            ) : (
              <p className="text-muted-foreground">这个技能不读取任何飞书数据。</p>
            )}
          </CardContent>
        </Card>
      }>
        <section className="flex flex-col gap-1.5">
          <h3 className="text-xs text-muted-foreground">做什么</h3>
          <p className="text-base">{s.what}</p>
        </section>
        <FoldCard title="完整说明" note="Stevin 用这个技能时读到的全文" defaultOpen>
          <pre className="rounded-lg bg-muted p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap">{`# ${s.name}\n\n## 何时使用\n用户提到「${s.name}」相关的请求时。\n\n## 步骤\n1. 确认范围和交付位置\n2. 读取所需数据\n3. 按模板产出，写回飞书\n4. 需要审批的动作先停下来问`}</pre>
        </FoldCard>
        {s.refs > 0 && (
          <FoldCard title="补充资料" note={`${s.refs} 份，按需读取`}>
            <ItemGroup>
              {Array.from({ length: s.refs }, (_, i) => (
                <Item key={i} size="xs" variant="muted"><ItemContent><ItemTitle className="font-mono text-xs font-normal">references/part-{i + 1}.md</ItemTitle></ItemContent></Item>
              ))}
            </ItemGroup>
          </FoldCard>
        )}
      </DetailGrid>
    </div>
  )
}
