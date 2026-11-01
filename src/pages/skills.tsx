import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ListTable, LogoTile, NameCell, RowMenu } from "@/components/page-table"
import { useState } from "react"
import { Lightbulb, ShieldCheck } from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Item, ItemContent, ItemGroup, ItemTitle } from "@/components/ui/item"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Switch } from "@/components/ui/switch"
import { skills as seed } from "@/data"

export function SkillsPage() {
  const [items, setItems] = useState(seed)
  const [openId, setOpenId] = useState<string | null>(null)
  const open = items.find((s) => s.id === openId)
  const toggle = (id: string, on: boolean) => setItems((all) => all.map((s) => (s.id === id ? { ...s, on } : s)))

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">已启用 {items.filter((s) => s.on).length}/{items.length} 个技能。Stevin 只在需要时读取技能说明。</p>
      <ListTable>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="w-full">技能</TableHead>
            <TableHead className="hidden md:table-cell">权限</TableHead>
            <TableHead>状态</TableHead>
            <TableHead className="w-8" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((s) => (
            <TableRow key={s.id} className="cursor-pointer" onClick={() => setOpenId(s.id)}>
              <TableCell className="max-w-0">
                <NameCell media={<LogoTile className={s.on ? "" : "text-muted-foreground"}><Lightbulb /></LogoTile>} title={s.name} sub={s.what} />
              </TableCell>
              <TableCell className="hidden md:table-cell">{s.perms > 0 ? `${s.perms} 项权限` : "—"}</TableCell>
              <TableCell onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center gap-2">
                  <span className="w-12">{s.on ? "已启用" : "已关闭"}</span>
                  <Switch checked={s.on} onCheckedChange={(v) => toggle(s.id, v)} aria-label={`启用或关闭 ${s.name}`} />
                </div>
              </TableCell>
              <TableCell><RowMenu items={[{ label: "查看详情", onSelect: () => setOpenId(s.id) }]} /></TableCell>
            </TableRow>
          ))}
        </TableBody>
      </ListTable>

      <Sheet open={!!open} onOpenChange={(o) => !o && setOpenId(null)}>
        <SheetContent className="sm:max-w-lg">
          {open && (
            <>
              <SheetHeader>
                <SheetTitle>{open.name}</SheetTitle>
                <SheetDescription className="font-mono text-xs">{open.id}</SheetDescription>
              </SheetHeader>
              <div className="flex flex-col gap-5 overflow-y-auto px-4 text-sm">
                <Field orientation="horizontal">
                  <FieldContent>
                    <FieldLabel htmlFor="s-on">{open.on ? "已启用" : "已关闭"}</FieldLabel>
                    <FieldDescription>对整个工作区生效。</FieldDescription>
                  </FieldContent>
                  <Switch id="s-on" checked={open.on} onCheckedChange={(v) => toggle(open.id, v)} />
                </Field>
                {!open.on && (
                  <Alert>
                    <AlertTitle>本工作区已关闭</AlertTitle>
                    <AlertDescription>有技能管理权限的人打开之前，Stevin 不会用这个技能。</AlertDescription>
                  </Alert>
                )}
                <section className="flex flex-col gap-1.5"><span className="text-xs text-muted-foreground">做什么</span><p>{open.what}</p></section>
                <section className="flex flex-col gap-2">
                  <span className="text-xs text-muted-foreground">会访问的飞书数据</span>
                  {open.access.length ? (
                    <div className="flex flex-wrap gap-1.5">{open.access.map((a) => <Badge key={a} variant="outline"><ShieldCheck />{a}</Badge>)}</div>
                  ) : (
                    <p className="text-muted-foreground">这个技能不读取任何飞书数据。</p>
                  )}
                </section>
                <section className="flex flex-col gap-1.5">
                  <span className="text-xs text-muted-foreground">完整说明</span>
                  <pre className="rounded-lg bg-muted p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap">{`# ${open.name}\n\n## 何时使用\n用户提到「${open.name}」相关的请求时。\n\n## 步骤\n1. 确认范围和交付位置\n2. 读取所需数据\n3. 按模板产出，写回飞书\n4. 需要审批的动作先停下来问`}</pre>
                </section>
                {open.refs > 0 && (
                  <section className="flex flex-col gap-1.5">
                    <span className="text-xs text-muted-foreground">补充资料</span>
                    <ItemGroup>
                      {Array.from({ length: open.refs }, (_, i) => (
                        <Item key={i} size="xs" variant="muted"><ItemContent><ItemTitle className="font-mono text-xs font-normal">references/part-{i + 1}.md</ItemTitle></ItemContent></Item>
                      ))}
                    </ItemGroup>
                  </section>
                )}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  )
}
