import { useDraftGuard } from "@/components/draft-guard"
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Button } from "@/components/ui/button"
import { StatusBadge } from "@/components/status"
import * as React from "react"
import { byName, OpenableTableRow, FillerRows, ListIcons, ListSearch, ListSort, ListTable, ListToolbar, LogoTile, NameCell, NoMatch, PageEmpty, RowMenu, TablePager, useListTools, usePaged } from "@/components/page-table"
import { useState } from "react"
import { ChevronRight, CirclePause, CirclePlay, Code, Copy, Eye, FilePlus, Lightbulb, Plus, RefreshCw, ShieldCheck, Upload, X } from "lucide-react"
import { TopBar } from "@/components/top-bar"
import { SETTING_ROWS, SettingRow } from "@/components/settings"
import { Switch } from "@/components/ui/switch"
import { Separator } from "@/components/ui/separator"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { Input } from "@/components/ui/input"
import { DropdownMenuItem } from "@/components/ui/dropdown-menu"
import { toast } from "sonner"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Item, ItemActions, ItemContent, ItemGroup, ItemTitle } from "@/components/ui/item"
import { skillCatalog, skills as seed } from "@/data"
import { announceSaved, DetailGrid, DetailHead, EditActions, HeadEdit, HeadMore, openDetail, Prop, SidePanel } from "@/components/detail"
import { Field, FieldError, FieldGroup } from "@/components/ui/field"
import { Textarea } from "@/components/ui/textarea"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { tr } from "@/i18n"
import { CustomizeNav } from "@/components/customize"
import { useDemo } from "@/demo"
import { cn } from "@/lib/utils"
import ReactMarkdown, { type Components } from "react-markdown"

export function SkillsPage({ sub }: { sub?: string }) {
  const { fresh } = useDemo()
  const [items, setItems] = useState<Skill[]>(() => (fresh ? [] : [...seed]))
  // As the MCP page: 已添加 (yours) and 可添加 (what the team's repository offers).
  const [view, setView] = useState("yours")
  const toggle = (id: string, on: boolean) => { const source = seed.find((s) => s.id === id); if (source) source.on = on; setItems((all) => all.map((s) => (s.id === id ? { ...s, on } : s))) }
  const shown = sub ? items.find((s) => s.id === sub) : undefined
  const catalog = skillCatalog.filter((k) => !items.some((i) => i.id === k.id))
  const rows: Skill[] = view === "yours" ? items : catalog.map((k) => ({ ...k, on: false }))
  const add = (k: (typeof skillCatalog)[number]) => {
    const s = { ...k, on: true } as Skill
    seed.unshift(s as (typeof seed)[number])
    setItems((all) => [s, ...all])
    toast(tr("已添加 {0}", [k.name]), { description: tr("已经启用，Stevin 遇到相关的请求时会用它。") })
  }
  const tools = useListTools(rows, (k) => `${k.name} ${k.id} ${k.what}`, byName((k: Skill) => k.name))
  const paged = usePaged(tools.rows, `${view}|${tools.key}`)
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
  if (shown) return <SkillDetail key={shown.id} s={shown} onToggle={(on) => toggle(shown.id, on)} onSave={(p) => save(shown.id, p)} onDuplicate={() => { let n = 1; while (seed.some((x) => x.id === `${shown.id}-copy-${n}`)) n++; const copy = { ...shown, id: `${shown.id}-copy-${n}`, name: tr("{0}（副本）", [shown.name]), on: false }; seed.unshift(copy); setItems((all) => [copy, ...all]); location.hash = `skills/${copy.id}`; toast(tr("副本已创建，默认停用"), { description: copy.name }) }} />

  return (
    <div className="flex flex-col gap-4">
      <ListToolbar lead={<CustomizeNav current="skills" />} value={view} onValueChange={setView} tabs={[
        { value: "yours", label: tr("已添加|技能"), count: items.length },
        { value: "discover", label: tr("可添加|技能"), count: catalog.length },
      ]}>
        {/* The page's two actions on the segments' line, at its right end: pull the team's skills
            from their repository, and write a new one. */}
        {!(view === "yours" && !items.length) && <ListIcons>
          <ListSearch value={tools.q} onChange={tools.setQ} label={tr("搜索技能")} />
          <ListSort value={tools.sort} onValueChange={tools.setSort} options={byName((k: Skill) => k.name)} />
        </ListIcons>}
        <Button variant="outline" onClick={() => toast.promise(new Promise((r) => setTimeout(r, 1200)), { loading: tr("正在同步技能仓库…"), success: tr("已同步，技能都是最新的"), error: tr("同步失败") })}>
          <RefreshCw data-icon="inline-start" />{tr("同步仓库")}
        </Button>
        <Button onClick={() => { location.hash = "skills/new" }}><Plus data-icon="inline-start" />{tr("新建技能")}</Button>
      </ListToolbar>
      {/* A first login has no skills yet: say what they are and where to get the first. */}
      {view === "yours" && !items.length ? (
        <PageEmpty icon={<Lightbulb />} title={tr("添加第一个技能")} description={tr("从团队技能库添加，或新建技能，告诉 Stevin 怎么做。")}>
          <Button variant="secondary" onClick={() => setView("discover")}>{tr("查看可添加的技能")}</Button>
        </PageEmpty>
      ) : tools.rows.length ? (
        <ListTable>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>{tr("名称")}</TableHead>
              <TableHead className="hidden w-24 md:table-cell">{tr("所需权限")}</TableHead>
              <TableHead className="w-24">{tr("状态")}</TableHead>
              <TableHead className="w-12"><span className="sr-only">{tr("操作")}</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {paged.rows.map((s) => view === "discover" ? (
              <TableRow key={s.id}>
                <TableCell className="max-w-0">
                  <NameCell media={<LogoTile><Lightbulb /></LogoTile>} title={s.name} sub={s.what} />
                </TableCell>
                <TableCell className="hidden md:table-cell tabular-nums">{s.perms > 0 ? tr("{0} 项", [s.perms]) : "—"}</TableCell>
                <TableCell><Button size="sm" variant="outline" onClick={() => add(skillCatalog.find((k) => k.id === s.id)!)}>{tr("添加")}</Button></TableCell>
                <TableCell>
                  <RowMenu items={[{ label: tr("添加"), icon: Plus, onSelect: () => add(skillCatalog.find((k) => k.id === s.id)!) }]} />
                </TableCell>
              </TableRow>
            ) : (
              <OpenableTableRow key={s.id} onOpen={() => openDetail("skills", s.id)}>
                <TableCell className="max-w-0">
                  <NameCell media={<LogoTile><Lightbulb /></LogoTile>} title={s.name} sub={s.what} />
                </TableCell>
                <TableCell className="hidden md:table-cell tabular-nums">{s.perms > 0 ? tr("{0} 项", [s.perms]) : "—"}</TableCell>
                <TableCell>{s.on ? <StatusBadge tone="ok">{tr("已启用")}</StatusBadge> : <StatusBadge tone="idle">{tr("已停用")}</StatusBadge>}</TableCell>
                <TableCell>
                  <RowMenu items={[
                    { label: tr("查看详情"), icon: Eye, onSelect: () => openDetail("skills", s.id) },
                    { label: s.on ? tr("停用") : tr("启用"), icon: s.on ? CirclePause : CirclePlay, onSelect: () => toggle(s.id, !s.on) },
                  ]} />
                </TableCell>
              </OpenableTableRow>
            ))}
            <FillerRows paged={paged} cols={4} />
          </TableBody>
        </ListTable>
      ) : <NoMatch onClear={tools.searching ? () => tools.setQ("") : undefined} />}
      <TablePager paged={paged} />
    </div>
  )
}

type Skill = (typeof seed)[number] & { doc?: string; team?: boolean }

// The full instructions Stevin reads (a skill's SKILL.md); until someone edits them, a template
// built from its name.
const docOf = (s: Skill) => s.doc ?? tr("# {0}\n\n## 何时使用\n用户提到「{1}」相关的请求时。\n\n## 步骤\n1. 确认范围和交付位置\n2. 读取所需数据\n3. 按模板产出，写回飞书\n4. 需要审批的动作先停下来问", [s.name, s.name])
const markdownComponents: Components = {
  h1: ({ children }) => <h1 className="text-lg font-semibold">{children}</h1>,
  h2: ({ children }) => <h2 className="mt-4 text-base font-medium">{children}</h2>,
  p: ({ children }) => <p className="text-sm leading-6">{children}</p>,
  ol: ({ children }) => <ol className="list-decimal space-y-1 pl-5">{children}</ol>,
  ul: ({ children }) => <ul className="list-disc space-y-1 pl-5">{children}</ul>,
  li: ({ children }) => <li className="text-sm leading-6">{children}</li>,
  code: ({ children }) => <code className="rounded bg-muted px-1 font-mono text-xs">{children}</code>,
  pre: ({ children }) => <pre className="overflow-x-auto rounded-lg bg-sidebar p-3 [&_code]:bg-transparent [&_code]:p-0">{children}</pre>,
  a: ({ children, href, title }) => <a href={href} title={title} className="underline">{children}</a>,
}

const NAME = /^[a-z0-9-]{1,24}$/
// The instructions a new skill starts from (its SKILL.md body; the frontmatter is built from
// the name and 做什么).
const TEMPLATE_BODY = tr("# 我的技能\n\n## 何时使用\n用户提到……的时候。\n\n## 步骤\n1. \n2. \n")

// 新建技能 (#skills/new), laid out as 新建自动化 and a skill's own page: the name in the head
// (lowercase letters, digits and -, at most 24) with 创建后启用 at the right; in the main
// column 做什么 (the description Stevin reads to decide when to use it), 完整说明 (the
// instructions, Markdown) and 补充资料 (添加文件 / 上传文件… in its head; .py files are
// sandbox helpers); 团队技能 in the 详情 card at the side; 取消 / 创建 in the sticky top bar
// (创建 says what is missing, and marks it, until the name and 做什么 are right). What is saved is the
// SKILL.md: its frontmatter (name, description) and then the instructions.
function NewSkill({ taken, onCreate }: { taken: string[]; onCreate: (k: Skill) => void }) {
  const [name, setName] = useState("")
  const [what, setWhat] = useState("")
  const [body, setBody] = useState(TEMPLATE_BODY)
  const [on, setOn] = useState(true)
  const [team, setTeam] = useState(false)
  const [files, setFiles] = useState<{ key: number; name: string }[]>([])
  const guard = useDraftGuard(!!name || !!what || body !== TEMPLATE_BODY || !on || team || files.length > 0)
  const upload = React.useRef<HTMLInputElement>(null)
  const n = name.trim()
  // After a blocked 创建, what is still wrong is marked.
  const [tried, setTried] = useState(false)
  const reason = !n ? tr("请输入自动化名称")
    : !NAME.test(n) ? tr("名称只能用小写字母、数字和 -，最多 24 个字符。")
    : taken.includes(n) ? tr("已存在名为「{0}」的技能。", [n])
    : !what.trim() ? tr("请描述需要完成的工作") : undefined
  const add = (names: string[]) => setFiles((f) => [...f, ...names.map((x, i) => ({ key: Date.now() + i, name: x }))])
  const create = () => {
    if (reason) return
    const doc = `---\nname: ${n}\ndescription: ${what.trim()}\n---\n${body}`
    guard.commit(() => onCreate({ id: n, name: n, on, perms: 0, refs: files.filter((f) => f.name.trim()).length, what: what.trim(), access: [], doc, team }))
  }
  return (
    <div className="flex flex-col gap-8">
      <DetailHead
        media={<Lightbulb className="text-muted-foreground" />}
        title={n}
        editTitle={{ value: name, onChange: setName, label: tr("名称"), placeholder: "my-skill", invalid: (tried || !!n) && (!NAME.test(n) || taken.includes(n)) }}
        meta={<span>{tr("小写字母、数字和 -，最多 24 个字符")}</span>}
      />
      <TopBar slot="actions">
        <>
          <label className="flex items-center gap-2">
            <span className="max-sm:hidden">{tr("创建后启用")}</span>
            <Switch checked={on} onCheckedChange={setOn} aria-label={tr("创建后启用")} />
          </label>
          <Separator orientation="vertical" className="mx-1 h-5" />
          <EditActions saveLabel={tr("创建")} onCancel={() => guard.discard(() => { location.hash = "skills" })} onSave={create} onBlocked={() => setTried(true)} reason={reason} />
        </>
      </TopBar>
      <DetailGrid aside={
        <SidePanel>
          <h3 className="text-xs text-muted-foreground">{tr("详情")}</h3>
          <FieldGroup className={SETTING_ROWS}>
            <SettingRow inline label={tr("团队技能")} htmlFor="k-team" description={tr("启用后，工作区所有成员均可使用；未启用时仅你可使用。")}>
              <Switch id="k-team" checked={team} onCheckedChange={setTeam} />
            </SettingRow>
          </FieldGroup>
        </SidePanel>
      }>
        <Card>
          <CardHeader><CardTitle>{tr("做什么")}</CardTitle><CardDescription>{tr("描述技能的适用场景，Stevin 会据此判断何时使用。")}</CardDescription></CardHeader>
          <CardContent>
            <Textarea value={what} onChange={(e) => setWhat(e.target.value)} aria-label={tr("做什么")} aria-invalid={tried && !what.trim() || undefined} placeholder={tr("例如：用户要整理会议录音或逐字稿时，提取决定和待办。")} className="min-h-20 bg-sidebar dark:bg-sidebar" />
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>{tr("完整说明")}</CardTitle><CardDescription>{tr("Stevin 用这个技能时读到的全文，Markdown。")}</CardDescription></CardHeader>
          <CardContent>
            <Textarea value={body} onChange={(e) => setBody(e.target.value)} aria-label={tr("完整说明")} spellCheck={false} className="min-h-64 bg-sidebar font-mono text-xs leading-relaxed md:text-xs dark:bg-sidebar" />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{tr("补充资料")}</CardTitle>
            <CardDescription>{tr("技能里让 Stevin 打开的文件；.py 文件会成为沙箱里的辅助脚本。")}</CardDescription>
          </CardHeader>
          {/* The head keeps to its title and line; 添加文件 / 上传文件… sit in the body: inside
              the empty box while there is nothing, under the list once there is. */}
          <CardContent className="flex flex-col gap-3">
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
            ) : null}
            <div className={cn("flex flex-wrap items-center gap-2", !files.length && "flex-col justify-center rounded-lg border border-dashed py-6")}>
              {!files.length && <p className="text-muted-foreground">{tr("尚未添加补充资料。")}</p>}
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Button variant="outline" size="sm" onClick={() => add([""])}><FilePlus data-icon="inline-start" />{tr("添加文件")}</Button>
                <Button variant="outline" size="sm" onClick={() => upload.current?.click()}><Upload data-icon="inline-start" />{tr("上传文件…")}</Button>
              </div>
              <input ref={upload} type="file" multiple hidden onChange={(e) => { add([...(e.target.files ?? [])].map((f) => f.name)); e.target.value = "" }} />
            </div>
          </CardContent>
        </Card>
      </DetailGrid>
    </div>
  )
}

// A folding card, drawn as a permissions group: a 48-tall grey row (⌄, the title, a note at the
// right), the whole row the trigger; folded until opened.
function FoldCard({ title, note, children, defaultOpen = false }: { title: React.ReactNode; note?: string; children: React.ReactNode; defaultOpen?: boolean }) {
  return (
    <Collapsible asChild defaultOpen={defaultOpen}>
      <Card className="gap-0 py-0">
        <CollapsibleTrigger className="group/fold flex h-12 w-full items-center gap-2 bg-muted/30 px-4 text-left text-sm font-medium hover:bg-muted/60 data-[state=open]:border-b">
          <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-data-[state=open]/fold:rotate-90" />
          {title}
          {note && <span className="ml-auto truncate text-xs font-normal text-muted-foreground">{note}</span>}
        </CollapsibleTrigger>
        <CollapsibleContent><CardContent className="py-4">{children}</CardContent></CollapsibleContent>
      </Card>
    </Collapsible>
  )
}

// A skill's own page (#skills/meeting-notes), as the console's: its tile and name, on or off
// with the switch beside it; what it does, its full instructions and references folding;
// the Feishu data it reads at the side.
// 编辑 makes the name, what it does and the full instructions editable in place.
function SkillDetail({ s, onToggle, onSave, onDuplicate }: { s: Skill; onToggle: (on: boolean) => void; onSave: (p: Partial<Skill>) => void; onDuplicate: () => void }) {
  const [edit, setEdit] = useState<{ name: string; what: string; doc: string } | null>(null)
  const [tried, setTried] = useState(false)
  const [expandedDoc, setExpandedDoc] = useState(false)
  const [showSource, setShowSource] = useState(false)
  const doc = docOf(s)
  const body = doc.replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/, "")
  const longDoc = body.split("\n").length > 20
  const guard = useDraftGuard(!!edit && (edit.name !== s.name || edit.what !== s.what || edit.doc !== docOf(s)))
  const bad = edit && { name: !edit.name.trim(), what: !edit.what.trim() }
  const saveEdit = () => {
    if (!edit) return
    setTried(true)
    if (bad?.name || bad?.what) return
    guard.commit(() => onSave({ name: edit.name.trim(), what: edit.what.trim(), doc: edit.doc }))
    setEdit(null)
    toast(tr("已保存"), { description: edit.name.trim() })
  }
  return (
    <div className="flex flex-col gap-8">
      <DetailHead
        media={<Lightbulb className={cn("size-5", !s.on && "text-muted-foreground")} />}
        title={s.name}
        editTitle={edit ? { value: edit.name, onChange: (v) => setEdit({ ...edit, name: v }), label: tr("名称"), invalid: tried && bad?.name } : undefined}
        // As the automation's head: one grey line (its id · permissions · references · when it
        // changed), 编辑 and ⋯, the switch at the far right; while editing, 取消 / 保存.
        meta={<>{s.perms > 0 && <span>{tr("{0} 项权限", [s.perms])}</span>}{s.refs > 0 && <span>{tr("{0} 份补充资料", [s.refs])}</span>}{!s.on && <span>{tr("已停用")}</span>}</>}
        toggle={edit ? undefined : { checked: s.on, onCheckedChange: onToggle, label: tr("启用或关闭 {0}", [s.name]) }}
        actions={edit ? <EditActions onCancel={() => guard.discard(() => setEdit(null))} onSave={saveEdit} /> : <>
          <HeadEdit onClick={() => { setEdit({ name: s.name, what: s.what, doc: docOf(s) }); setTried(false) }} />
          <HeadMore>
              <DropdownMenuItem onSelect={onDuplicate}><Copy />{tr("复制一份")}</DropdownMenuItem>
          </HeadMore>
        </>}
      />
      {!s.on && (
        <Alert>
          <AlertTitle>{tr("本工作区已停用")}</AlertTitle>
          <AlertDescription>{tr("具有技能管理权限的成员启用后，Stevin 才会使用此技能。")}</AlertDescription>
        </Alert>
      )}
      {/* As an automation's, an integration's and an MCP server's page: the main column holds the
          instructions and references, the grey panel at the right what the skill is. */}
      <DetailGrid aside={
        <SidePanel>
          <Prop label={tr("标识")}><span className="font-mono text-xs">{s.id}</span></Prop>
          <Prop label={tr("权限")}>
            {s.access.length ? (
              <div className="flex flex-wrap gap-1.5">{s.access.map((a) => <Badge key={a} variant="outline" className="bg-background font-normal"><ShieldCheck />{a}</Badge>)}</div>
            ) : <span className="text-muted-foreground">{tr("这个技能不读取任何飞书数据。")}</span>}
          </Prop>
          <Prop label={tr("范围|技能")}><span>{s.team ? tr("团队技能") : tr("本工作区")}</span></Prop>
          <Prop label={tr("更新于")}><span>{tr("{0}月{1}日", [10, 14 + (s.id.length % 10)])}</span></Prop>
        </SidePanel>
      }>
        {edit ? <>
          <Field data-invalid={tried && bad?.what || undefined}>
            <h3 className="text-xs text-muted-foreground">{tr("做什么")}</h3>
            <Textarea value={edit.what} onChange={(e) => setEdit({ ...edit, what: e.target.value })} aria-label={tr("做什么")} aria-invalid={tried && bad?.what || undefined} className="min-h-20" />
            {tried && bad?.what && <FieldError>{tr("简要描述技能的用途。")}</FieldError>}
          </Field>
          <Card>
            <CardHeader><CardTitle>{tr("完整说明")}</CardTitle><CardDescription>{tr("Stevin 用这个技能时读到的全文，Markdown。")}</CardDescription></CardHeader>
            <CardContent>
              <Textarea value={edit.doc} onChange={(e) => setEdit({ ...edit, doc: e.target.value })} aria-label={tr("完整说明")} spellCheck={false} className="min-h-64 font-mono text-xs leading-relaxed md:text-xs" />
            </CardContent>
          </Card>
        </> : <>
          <Prop label={tr("做什么")}><p className="text-base">{s.what}</p></Prop>
          <FoldCard title={tr("完整说明")} note={tr("Stevin 用这个技能时读到的全文")} defaultOpen>
            <div className="relative">
              <ToggleGroup type="single" variant="outline" size="sm" spacing={0} value={showSource ? "source" : "formatted"} onValueChange={(value) => { if (value) setShowSource(value === "source") }} aria-label={tr("完整说明")} className="absolute top-2 right-2 z-10">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <ToggleGroupItem value="formatted" aria-label={tr("排版")} className="aria-checked:bg-muted aria-checked:text-foreground"><Eye /></ToggleGroupItem>
                  </TooltipTrigger>
                  <TooltipContent>{tr("排版")}</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <ToggleGroupItem value="source" aria-label={tr("源码")} className="aria-checked:bg-muted aria-checked:text-foreground"><Code /></ToggleGroupItem>
                  </TooltipTrigger>
                  <TooltipContent>{tr("源码")}</TooltipContent>
                </Tooltip>
              </ToggleGroup>
              {showSource ? (
                <pre className="rounded-lg bg-sidebar p-4 pr-20 font-mono text-xs leading-relaxed whitespace-pre-wrap" style={longDoc && !expandedDoc ? { display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: 20, overflow: "hidden" } : undefined}>{doc}</pre>
              ) : (
                <div className="relative">
                  <div className={cn("space-y-3 pr-20", longDoc && !expandedDoc && "max-h-96 overflow-hidden")}>
                    <ReactMarkdown components={markdownComponents}>{body}</ReactMarkdown>
                  </div>
                  {longDoc && !expandedDoc && <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-card to-transparent" />}
                </div>
              )}
            </div>
            {longDoc && <Button variant="ghost" size="sm" className="mt-2" onClick={() => setExpandedDoc((expanded) => !expanded)}>{expandedDoc ? tr("收起") : tr("展开全部")}</Button>}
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
