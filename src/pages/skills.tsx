import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Button } from "@/components/ui/button"
import { StatusBadge } from "@/components/status"
import * as React from "react"
import { FillerRows, ListTable, ListToolbar, LogoTile, NameCell, NoMatch, RowMenu, TablePager, usePaged } from "@/components/page-table"
import { useState } from "react"
import { ChevronDown, Copy, FilePlus, Lightbulb, Plus, RefreshCw, ShieldCheck, Upload, X } from "lucide-react"
import { TopBar } from "@/components/top-bar"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { DropdownMenuItem } from "@/components/ui/dropdown-menu"
import { toast } from "sonner"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Item, ItemActions, ItemContent, ItemGroup, ItemTitle } from "@/components/ui/item"
import { skills as seed } from "@/data"
import { announceSaved, DetailGrid, DetailHead, EditActions, HeadEdit, HeadMore, openDetail } from "@/components/detail"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Textarea } from "@/components/ui/textarea"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { tr } from "@/i18n"

export function SkillsPage({ sub }: { sub?: string }) {
  const [items, setItems] = useState<Skill[]>(seed)
  const [view, setView] = useState("all")
  const toggle = (id: string, on: boolean) => setItems((all) => all.map((s) => (s.id === id ? { ...s, on } : s)))
  const shown = sub ? items.find((s) => s.id === sub) : undefined
  const rows = items.filter((s) => (view === "all" || (view === "on") === s.on))
  const paged = usePaged(rows, view)
  // A save writes into the skill itself too (the shell's breadcrumb and ⌘K read the same list).
  const save = (id: string, patch: Partial<Skill>) => {
    Object.assign(seed.find((x) => x.id === id)!, patch)
    setItems((all) => all.map((x) => (x.id === id ? { ...x, ...patch } : x)))
    announceSaved()
  }
  // 新建技能: a skill of your own (or the team's), written as its SKILL.md; it opens once saved.
  const create = (k: Skill) => {
    seed.unshift(k as (typeof seed)[number])
    setItems((all) => [k, ...all])
    location.hash = `skills/${k.id}`
    toast(tr("技能已创建"), { description: k.name })
  }
  if (sub === "new") return <NewSkill taken={items.map((k) => k.id)} onCreate={create} />
  if (shown) return <SkillDetail key={shown.id} s={shown} onToggle={(on) => toggle(shown.id, on)} onSave={(p) => save(shown.id, p)} />

  return (
    <div className="flex flex-col gap-4">
      {/* The page's two actions in the top bar: pull the team's skills from their repository,
          and write a new one. */}
      <TopBar slot="actions">
        <Button variant="outline" size="sm" onClick={() => toast.promise(new Promise((r) => setTimeout(r, 1200)), { loading: tr("正在同步技能仓库…"), success: tr("已同步，技能都是最新的"), error: tr("同步失败") })}>
          <RefreshCw data-icon="inline-start" />{tr("同步仓库")}
        </Button>
        <Button size="sm" onClick={() => { location.hash = "skills/new" }}><Plus data-icon="inline-start" />{tr("新建技能")}</Button>
      </TopBar>
      <p className="text-muted-foreground">{tr("Stevin 学会的事：团队的技能，和你自己的。")}</p>
      <ListToolbar value={view} onValueChange={setView} tabs={[
        { value: "all", label: tr("全部"), count: items.length },
        { value: "on", label: tr("已启用"), count: items.filter((s) => s.on).length },
        { value: "off", label: tr("已关闭"), count: items.filter((s) => !s.on).length },
      ]} />
      {rows.length ? (
        <ListTable>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>{tr("名称")}</TableHead>
              <TableHead className="hidden w-24 md:table-cell">{tr("权限")}</TableHead>
              <TableHead className="w-24">{tr("状态")}</TableHead>
              <TableHead className="w-12" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {paged.rows.map((s) => (
              <TableRow key={s.id} className="cursor-pointer" onClick={() => openDetail("skills", s.id)}>
                <TableCell className="max-w-0">
                  <NameCell media={<LogoTile><Lightbulb /></LogoTile>} title={s.name} sub={s.what} />
                </TableCell>
                <TableCell className="hidden md:table-cell tabular-nums">{s.perms > 0 ? tr("{0} 项", [s.perms]) : "—"}</TableCell>
                <TableCell>{s.on ? <StatusBadge tone="ok">{tr("已启用")}</StatusBadge> : <StatusBadge tone="idle">{tr("已关闭")}</StatusBadge>}</TableCell>
                <TableCell>
                  <RowMenu items={[
                    { label: tr("查看详情"), onSelect: () => openDetail("skills", s.id) },
                    { label: s.on ? tr("关闭") : tr("启用"), onSelect: () => toggle(s.id, !s.on) },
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

type Skill = (typeof seed)[number] & { doc?: string; team?: boolean }

// A new SKILL.md: YAML frontmatter with its name and when to read it, then the instructions.
const TEMPLATE = `---
name: my-skill
description: ${tr("一句话说清 Stevin 什么时候该读这个技能。")}
---
# ${tr("我的技能")}

${tr("在这里写 Stevin 要照着做的说明。")}
`
const NAME = /^[a-z0-9-]{1,24}$/
// The frontmatter's name and description, or what is wrong with them.
function parseSkill(doc: string): { name?: string; description?: string; error?: string } {
  const m = doc.match(/^---\s*\n([\s\S]*?)\n---\s*(\n|$)/)
  if (!m) return { error: tr("开头要有 --- 包起来的 YAML 头信息。") }
  const field = (k: string) => m[1].match(new RegExp(`^${k}:\\s*(.*)$`, "m"))?.[1].trim()
  const name = field("name"), description = field("description")
  if (!name) return { error: tr("头信息里缺 name。") }
  if (!NAME.test(name)) return { error: tr("name 只能用小写字母、数字和 -，最多 24 个字符。") }
  if (!description) return { error: tr("头信息里缺 description。") }
  return { name, description }
}

// 新建技能 (#skills/new): its SKILL.md in a large plain editor, the files it may open below
// (添加文件 makes an empty one to name, 上传文件… takes files from the computer; .py ones run
// in the sandbox), whether it is the team's, and 取消 / 保存 in the sticky top bar (保存 off,
// the reason beside it, until the frontmatter is right).
function NewSkill({ taken, onCreate }: { taken: string[]; onCreate: (k: Skill) => void }) {
  const [doc, setDoc] = useState(TEMPLATE)
  const [files, setFiles] = useState<{ key: number; name: string }[]>([])
  const [team, setTeam] = useState(false)
  const upload = React.useRef<HTMLInputElement>(null)
  const parsed = parseSkill(doc)
  const reason = parsed.error ?? (taken.includes(parsed.name!) ? tr("已经有叫 {0} 的技能了。", [parsed.name!]) : undefined)
  const add = (names: string[]) => setFiles((f) => [...f, ...names.map((name, i) => ({ key: Date.now() + i, name }))])
  const save = () => {
    if (reason) return
    onCreate({ id: parsed.name!, name: parsed.name!, on: true, perms: 0, refs: files.filter((f) => f.name.trim()).length, what: parsed.description!, access: [], doc, team })
  }
  return (
    <div className="flex flex-col gap-6">
      <TopBar slot="actions"><EditActions onCancel={() => { location.hash = "skills" }} onSave={save} reason={reason} /></TopBar>
      <Card>
        <CardHeader>
          <CardTitle className="font-mono">SKILL.md</CardTitle>
          <CardDescription>{tr("YAML 头信息里写 name（小写字母、数字和 -，最多 24 个字符）和 description，后面是说明。")}</CardDescription>
        </CardHeader>
        <CardContent>
          <Field>
            <Textarea value={doc} onChange={(e) => setDoc(e.target.value)} aria-label="SKILL.md" aria-invalid={!!parsed.error || undefined} spellCheck={false}
              className="min-h-[28rem] font-mono text-xs leading-relaxed md:text-xs" />
            {parsed.error && <FieldError>{parsed.error}</FieldError>}
          </Field>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{tr("补充资料")}</CardTitle>
          <CardDescription>{tr("技能里让 Stevin 打开的文件；.py 文件会成为沙箱里的辅助脚本。")}</CardDescription>
          <CardAction className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => add([""])}><FilePlus data-icon="inline-start" />{tr("添加文件")}</Button>
            <Button variant="outline" size="sm" onClick={() => upload.current?.click()}><Upload data-icon="inline-start" />{tr("上传文件…")}</Button>
            <input ref={upload} type="file" multiple hidden onChange={(e) => { add([...(e.target.files ?? [])].map((f) => f.name)); e.target.value = "" }} />
          </CardAction>
        </CardHeader>
        <CardContent>
          {files.length ? (
            <ItemGroup className="gap-2">
              {files.map((f) => (
                <Item key={f.key} variant="outline" size="sm" className="flex-nowrap py-1.5">
                  <ItemContent className="min-w-0">
                    <Input value={f.name} onChange={(e) => setFiles((all) => all.map((x) => (x.key === f.key ? { ...x, name: e.target.value } : x)))} placeholder="references/notes.md"
                      aria-label={tr("文件名")} autoFocus={!f.name} className="h-8 border-0 px-0 font-mono text-xs shadow-none focus-visible:ring-0 md:text-xs dark:bg-transparent" />
                  </ItemContent>
                  <ItemActions>
                    {f.name.endsWith(".py") && <Badge variant="secondary" className="font-normal">{tr("沙箱脚本")}</Badge>}
                    <Button variant="ghost" size="icon-sm" aria-label={tr("移除 {0}", [f.name || tr("这个文件")])} onClick={() => setFiles((all) => all.filter((x) => x.key !== f.key))} className="text-muted-foreground hover:text-destructive"><X /></Button>
                  </ItemActions>
                </Item>
              ))}
            </ItemGroup>
          ) : <p className="rounded-lg border border-dashed py-5 text-center text-muted-foreground">{tr("还没有补充资料。")}</p>}
        </CardContent>
      </Card>
      <Field orientation="horizontal">
        <Checkbox id="k-team" checked={team} onCheckedChange={(v) => setTeam(!!v)} />
        <FieldLabel htmlFor="k-team" className="font-normal">{tr("设为团队技能（所有人的 Stevin 都会读）")}</FieldLabel>
      </Field>
      {/* On a phone the top bar has no room for the reason beside 保存: it is said here. */}
      {reason && <p className="text-xs text-muted-foreground sm:hidden">{reason}</p>}
    </div>
  )
}

// The full instructions Stevin reads (a skill's SKILL.md); until someone edits them, a template
// built from its name.
const docOf = (s: Skill) => s.doc ?? tr("# {0}\n\n## 何时使用\n用户提到「{1}」相关的请求时。\n\n## 步骤\n1. 确认范围和交付位置\n2. 读取所需数据\n3. 按模板产出，写回飞书\n4. 需要审批的动作先停下来问", [s.name, s.name])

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
              <Button variant="ghost" size="icon-sm" className="group/fold" aria-label={tr("展开或折叠")}><ChevronDown className="transition-transform group-data-[state=closed]/fold:-rotate-90" /></Button>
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
// 编辑 makes the name, what it does and the full instructions editable in place.
function SkillDetail({ s, onToggle, onSave }: { s: Skill; onToggle: (on: boolean) => void; onSave: (p: Partial<Skill>) => void }) {
  const [edit, setEdit] = useState<{ name: string; what: string; doc: string } | null>(null)
  const [tried, setTried] = useState(false)
  const bad = edit && { name: !edit.name.trim(), what: !edit.what.trim() }
  const saveEdit = () => {
    if (!edit) return
    setTried(true)
    if (bad?.name || bad?.what) return
    onSave({ name: edit.name.trim(), what: edit.what.trim(), doc: edit.doc })
    setEdit(null)
    toast(tr("已保存"), { description: edit.name.trim() })
  }
  return (
    <div className="flex flex-col gap-8">
      <DetailHead
        media={<Lightbulb className={s.on ? "" : "text-muted-foreground"} />}
        title={s.name}
        editTitle={edit ? { value: edit.name, onChange: (v) => setEdit({ ...edit, name: v }), label: tr("名称"), invalid: tried && bad?.name } : undefined}
        // As the automation's head: one grey line (its id · permissions · references · when it
        // changed), 编辑 and ⋯, the switch at the far right; while editing, 取消 / 保存.
        meta={<><span className="font-mono">{s.id}</span>{s.perms > 0 && <span>{tr("{0} 项权限", [s.perms])}</span>}{s.refs > 0 && <span>{tr("{0} 份补充资料", [s.refs])}</span>}<span>{tr("{0}月{1}日更新", [10, 14 + (s.id.length % 10)])}</span>{s.team && <span>{tr("团队技能")}</span>}{!s.on && <span>{tr("已关闭")}</span>}</>}
        toggle={edit ? undefined : { checked: s.on, onCheckedChange: onToggle, label: tr("启用或关闭 {0}", [s.name]) }}
        actions={edit ? <EditActions onCancel={() => setEdit(null)} onSave={saveEdit} /> : <>
          <HeadEdit onClick={() => { setEdit({ name: s.name, what: s.what, doc: docOf(s) }); setTried(false) }} />
          <HeadMore>
              <DropdownMenuItem onSelect={() => toast(tr("已复制，先关闭着"), { description: tr("{0}（副本）", [s.name]) })}><Copy />{tr("复制一份")}</DropdownMenuItem>
          </HeadMore>
        </>}
      />
      {!s.on && (
        <Alert>
          <AlertTitle>{tr("本工作区已关闭")}</AlertTitle>
          <AlertDescription>{tr("有技能管理权限的人打开之前，Stevin 不会用这个技能。")}</AlertDescription>
        </Alert>
      )}
      <DetailGrid aside={
        <Card>
          <CardHeader>
            <CardTitle>{tr("会访问的飞书数据")}</CardTitle>
            {s.access.length > 0 && <CardDescription>{tr("用这个技能时，Stevin 会按这些权限读写。")}</CardDescription>}
          </CardHeader>
          <CardContent>
            {s.access.length ? (
              <div className="flex flex-wrap gap-1.5">{s.access.map((a) => <Badge key={a} variant="outline"><ShieldCheck />{a}</Badge>)}</div>
            ) : (
              <p className="text-muted-foreground">{tr("这个技能不读取任何飞书数据。")}</p>
            )}
          </CardContent>
        </Card>
      }>
        {edit ? <>
          <Field data-invalid={tried && bad?.what || undefined}>
            <h3 className="text-xs text-muted-foreground">{tr("做什么")}</h3>
            <Textarea value={edit.what} onChange={(e) => setEdit({ ...edit, what: e.target.value })} aria-label={tr("做什么")} aria-invalid={tried && bad?.what || undefined} className="min-h-20" />
            {tried && bad?.what && <FieldError>{tr("写一句它做什么。")}</FieldError>}
          </Field>
          <Card>
            <CardHeader><CardTitle>{tr("完整说明")}</CardTitle><CardDescription>{tr("Stevin 用这个技能时读到的全文，Markdown。")}</CardDescription></CardHeader>
            <CardContent>
              <Textarea value={edit.doc} onChange={(e) => setEdit({ ...edit, doc: e.target.value })} aria-label={tr("完整说明")} spellCheck={false} className="min-h-64 font-mono text-xs leading-relaxed md:text-xs" />
            </CardContent>
          </Card>
        </> : <>
          <section className="flex flex-col gap-1.5">
            <h3 className="text-xs text-muted-foreground">{tr("做什么")}</h3>
            <p className="text-base">{s.what}</p>
          </section>
          <FoldCard title={tr("完整说明")} note={tr("Stevin 用这个技能时读到的全文")} defaultOpen>
            <pre className="rounded-lg bg-sidebar p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap">{docOf(s)}</pre>
          </FoldCard>
        </>}
        {s.refs > 0 && (
          <FoldCard title={tr("补充资料")} note={tr("{0} 份，按需读取", [s.refs])}>
            <ItemGroup>
              {Array.from({ length: s.refs }, (_, i) => (
                <Item key={i} size="xs" variant="muted" className="bg-sidebar"><ItemContent><ItemTitle className="font-mono text-xs font-normal">references/part-{i + 1}.md</ItemTitle></ItemContent></Item>
              ))}
            </ItemGroup>
          </FoldCard>
        )}
      </DetailGrid>
    </div>
  )
}
