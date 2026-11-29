import { useDraftGuard } from "@/components/draft-guard"
import { Button } from "@/components/ui/button"
import { byName, IconTip, ItemRow, stated, ListIcons, ListSearch, ListSection, ListSort, ListToolbar, LogoTile, NoMatch, RowMenu, useListTools } from "@/components/page-table"
import { useMemo, useState } from "react"
import { ArrowRight, Blocks, Calendar, ChevronRight, CirclePause, CirclePlay, Code2, Copy, Eye, FileText, Globe, Lightbulb, Mail, MessageSquare, Power, Presentation, RefreshCw, ShieldCheck, Sparkles, Table2, Users } from "lucide-react"
import { TopBar } from "@/components/top-bar"
import { DropdownMenuItem } from "@/components/ui/dropdown-menu"
import { toast } from "@/lib/toast"

import { mcpCatalog, mcpInstalled, people, skills as seed } from "@/data"
import { announceSaved, DetailGrid, DetailHead, DetailTabs, EditActions, Facts, FactTag, HeadMore, InfoPanel, openDetail, Panel, PanelRow, Prop, Section } from "@/components/detail"
import { MenuSelect } from "@/components/menu-select"
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field"
import { Textarea } from "@/components/ui/textarea"
import { tr } from "@/i18n"
import { dayOf } from "@/lib/time"
import { cn, ICON_LINK } from "@/lib/utils"
import { CustomizeAdd } from "@/components/customize-add"
import { DemoCustomMcpDialog } from "@/pages/mcps"
import { CustomizeNav, demoCustomizeCounts, scrollToAvailableWhenReady } from "@/components/customize"
import { navigate } from "@/lib/router"
import { FilesEditor, LiveSkillsPage, type Ref } from "@/pages/skills-live"
import { skillDisplayTitle, skillIconKind, type SkillIconKind } from "@/lib/skills"
import { useSession } from "@/session"

const SKILL_ICON: Record<SkillIconKind, typeof Lightbulb> = {
  contacts: Users,
  mail: Mail,
  chat: MessageSquare,
  slides: Presentation,
  doc: FileText,
  table: Table2,
  code: Code2,
  calendar: Calendar,
  web: Globe,
  media: Sparkles,
  personal: Sparkles,
  team: Blocks,
  default: Lightbulb,
}

export function SkillsPage({ sub }: { sub?: string }) {
  const { live } = useSession()
  if (live) return <LiveSkillsPage sub={sub} />
  return <DemoSkillsPage sub={sub} />
}

function DemoSkillsPage({ sub }: { sub?: string }) {
  const [items, setItems] = useState<Skill[]>(() => [...seed])
  const [customMcp, setCustomMcp] = useState(false)
  const shown = sub ? items.find((s) => s.id === sub) : undefined
  const toggle = (id: string, on: boolean) => {
    const source = seed.find((s) => s.id === id)
    if (source) source.on = on
    setItems((all) => all.map((s) => (s.id === id ? { ...s, on } : s)))
  }
  const tools = useListTools(items, (k) => `${k.title ?? ""} ${k.name} ${k.id} ${k.what} ${k.owner ? people.find((p) => p.email === k.owner)?.name ?? k.owner : ""}`, byName((k: Skill) => k.title || k.name))
  const teamRows = tools.rows.filter((s) => (s.section ?? "team") === "team")
  const mineRows = tools.rows.filter((s) => s.section === "mine")
  const othersRows = tools.rows.filter((s) => s.section === "others")
  const [expanded, setExpanded] = useState({ team: false, mine: false, others: false })
  const navCounts = demoCustomizeCounts("skills", items.length)
  // A save writes into the skill itself too (the shell's breadcrumb and ⌘K read the same list).
  const save = (id: string, patch: Partial<Skill>) => {
    const source = seed.find((x) => x.id === id)
    if (source) Object.assign(source, patch)
    setItems((all) => all.map((x) => (x.id === id ? { ...x, ...patch } : x)))
    announceSaved()
  }
  // 新建技能: a skill of your own (or the team's), written as its SKILL.md; it opens once saved.
  const create = (k: Skill) => {
    const skill = { ...k, section: k.team ? "team" as const : "mine" as const }
    seed.unshift(skill)
    setItems((all) => [skill, ...all])
    navigate(`skills/${k.id}`)
    toast.success(tr("技能已创建"), { description: k.name })
  }
  if (sub === "new") return <NewSkill taken={items.map((k) => k.id)} onCreate={create} />
  if (shown) return <SkillDetail key={shown.id} s={shown} onToggle={(on) => toggle(shown.id, on)} onSave={(p) => save(shown.id, p)} onDuplicate={() => { let n = 1; while (seed.some((x) => x.id === `${shown.id}-copy-${n}`)) n++; const id = `${shown.id}-copy-${n}`; const copy = { ...shown, id, name: id, title: shown.title ? tr("{0}（副本）", [shown.title]) : undefined, on: false, section: "mine" as const, owner: undefined, team: false }; seed.unshift(copy); setItems((all) => [copy, ...all]); navigate(`skills/${copy.id}`); toast.success(tr("副本已创建，默认停用"), { description: copy.title || copy.name }) }} />

  const renderSection = (section: "team" | "mine" | "others", title: string, rows: Skill[]) => rows.length > 0 && (
    <ListSection id={section} title={title} count={rows.length} action={rows.length > 8 && !tools.searching
      ? <Button variant="ghost" size="sm" onClick={() => setExpanded((state) => ({ ...state, [section]: !state[section] }))}>{expanded[section] ? tr("收起") : tr("显示全部 {0} 个", [rows.length])}</Button> : undefined}>
      {rows.slice(0, tools.searching || expanded[section] ? rows.length : 8).map((s) => {
        const owner = s.owner ? people.find((p) => p.email === s.owner)?.name ?? s.owner : ""
        const displayTitle = skillDisplayTitle(s.title, s.name)
        const meta = displayTitle !== s.name ? `${s.name} · ${s.what}` : s.what
        const Icon = SKILL_ICON[skillIconKind(s.name, section)]
        return <ItemRow key={s.id} media={<LogoTile><Icon /></LogoTile>} title={displayTitle}
          {...stated(s.on ? { tone: "ok", label: tr("已启用") } : { tone: "idle", label: tr("已停用") }, section === "others" ? `${owner} · ${meta}` : meta)}
          onOpen={() => openDetail("skills", s.id)} menu={<RowMenu items={[
            { label: tr("查看详情"), icon: Eye, onSelect: () => openDetail("skills", s.id) },
            ...(section === "others" ? [] : [{ label: s.on ? tr("停用") : tr("启用"), icon: s.on ? CirclePause : CirclePlay, onSelect: () => toggle(s.id, !s.on) }]),
          ]} />} />
      })}
    </ListSection>
  )

  return (
    <div className="flex flex-col gap-4">
      <ListToolbar primary={<CustomizeNav current="skills" counts={navCounts} />}>
        <ListIcons>
          {(teamRows.length > 0 || mineRows.length > 0 || tools.searching) && <>
            <ListSearch value={tools.q} onChange={tools.setQ} label={tr("搜索技能")} />
            <ListSort value={tools.sort} onValueChange={tools.setSort} options={byName((k: Skill) => k.title || k.name)} />
          </>}
          <IconTip label={tr("同步仓库")}>
            <Button variant="ghost" size="icon" aria-label={tr("同步仓库")} onClick={() => toast.promise(new Promise((r) => setTimeout(r, 1200)), { loading: tr("正在同步技能仓库…"), success: tr("已同步，技能都是最新的"), error: tr("同步失败") })}>
              <RefreshCw />
            </Button>
          </IconTip>
        </ListIcons>
        <CustomizeAdd onAddMcp={() => setCustomMcp(true)} />
      </ListToolbar>
      {tools.searching && !tools.rows.length ? <NoMatch>{tr("没有与「{0}」匹配的技能", [tools.q.trim()])}</NoMatch> : (
        <div className="flex flex-col gap-6">
          {renderSection("team", tr("团队技能|分组"), teamRows)}
          {mineRows.length ? renderSection("mine", tr("我的技能"), mineRows) : !tools.searching && (
            <ListSection id="mine" title={tr("我的技能")} count={0}>
              <p className="text-sm text-muted-foreground">{tr("你还没有自己的技能。")} <button type="button" className={cn(ICON_LINK, "rounded-sm align-bottom outline-none focus-visible:outline-1 focus-visible:outline-info-border")} onClick={() => navigate("skills/new")}>{tr("新建技能")}<ArrowRight /></button></p>
            </ListSection>
          )}
          {renderSection("others", tr("成员的技能"), othersRows)}
        </div>
      )}
      <DemoCustomMcpDialog open={customMcp} onOpenChange={setCustomMcp} onBrowseAvailable={() => { navigate("mcps"); scrollToAvailableWhenReady() }} taken={[...mcpInstalled, ...mcpCatalog].map((m) => m.id)} onAdd={(m) => {
        mcpInstalled.push(m)
        toast.success(tr("已注册并安装 {0}", [m.name]), { description: tr("连接账号并审核工具后才会开放。") })
      }} />
    </div>
  )
}

// `files` is the reference files once someone has written them (a new skill, a saved edit);
// a seeded skill only counts them (`refs`) and gets a file to show for each.
type Skill = (typeof seed)[number] & { title?: string; doc?: string; team?: boolean; files?: { name: string; text: string }[] }

// The full instructions Stevin reads (a skill's SKILL.md); until someone edits them, a template
// built from its name.
const docOf = (s: Skill) => s.doc ?? tr("# {0}\n\n## 何时使用\n用户提到「{1}」相关的请求时。\n\n## 步骤\n1. 确认范围和交付位置\n2. 读取所需数据\n3. 按模板产出，写回飞书\n4. 需要审批的动作先停下来问", [s.name, s.name])

const NAME = /^[a-z0-9-]{1,24}$/
// The instructions a new skill starts from (its SKILL.md body; the frontmatter is built from
// the name and 做什么).
const TEMPLATE_BODY = tr("# 我的技能\n\n## 何时使用\n用户提到……的时候。\n\n## 步骤\n1. \n2. \n")

// 新建技能 (#skills/new), laid out as the live page: the name in the head (lowercase letters,
// digits and -, at most 24); 做什么 (the description Stevin reads to decide when to use it) and
// 团队技能 as fields; then its files in one frame (完整说明 first, the reference files after it;
// .py files are sandbox helpers); 取消 / 创建 in the sticky top bar (创建 says what is missing,
// and marks it, until the name and 做什么 are right). What is saved is the SKILL.md: its
// frontmatter (name, description) and then the instructions.
function NewSkill({ taken, onCreate }: { taken: string[]; onCreate: (k: Skill) => void }) {
  const [name, setName] = useState("")
  const [what, setWhat] = useState("")
  const [body, setBody] = useState(TEMPLATE_BODY)
  const [team, setTeam] = useState(false)
  const [refs, setRefs] = useState<Ref[]>([])
  const guard = useDraftGuard(!!name || !!what || body !== TEMPLATE_BODY || team || refs.length > 0)
  const n = name.trim()
  // After a blocked 创建, what is still wrong is marked.
  const [tried, setTried] = useState(false)
  const reason = !n ? tr("请输入技能名称")
    : !NAME.test(n) ? tr("名称只能用小写字母、数字和 -，最多 24 个字符。")
    : taken.includes(n) ? tr("已存在名为「{0}」的技能。", [n])
    : !what.trim() ? tr("请描述需要完成的工作") : undefined
  const create = () => {
    if (reason) return
    const doc = `---\nname: ${n}\ndescription: ${what.trim()}\n---\n${body}`
    const files = refs.filter((f) => f.name.trim()).map((f) => ({ name: f.name.trim(), text: f.text }))
    guard.commit(() => onCreate({ id: n, name: n, on: true, perms: 0, refs: files.length, what: what.trim(), access: [], doc, team, files }))
  }
  const nameInvalid = (tried || !!n) && (!NAME.test(n) || taken.includes(n))
  return (
    <div className="flex flex-col gap-6">
      <TopBar slot="actions"><EditActions saveLabel={tr("创建")} onCancel={() => guard.discard(() => { navigate("skills") })} onSave={create} onBlocked={() => setTried(true)} reason={reason} /></TopBar>
      <DetailGrid className="gap-x-12 gap-y-8" contentClassName="gap-8" aside={
        <Facts>
          <Field>
            <FieldLabel>{tr("可见范围")}</FieldLabel>
            <MenuSelect
              value={team ? "team" : "mine"}
              onValueChange={(v) => setTeam(v === "team")}
              label={tr("可见范围")}
              className="w-full"
              options={[
                { value: "mine", label: tr("个人技能") },
                { value: "team", label: tr("团队技能") },
              ]}
            />
            <FieldDescription className="text-xs">
              {team ? tr("工作区所有成员均可使用。") : tr("仅你自己可使用。")}
            </FieldDescription>
          </Field>
        </Facts>
      }>
        <DetailHead
          title={n || tr("新建技能")}
          editTitle={{ value: name, onChange: setName, label: tr("技能名称"), showLabel: true, placeholder: "my-skill", invalid: nameInvalid, field: true }}
          meta={<span>{tr("小写字母、数字和 -，最多 24 个字符")}</span>}
        />
        <Field className="min-w-0" data-invalid={tried && !what.trim() || undefined}>
          <FieldLabel htmlFor="k-what">{tr("做什么")}</FieldLabel>
          <Textarea id="k-what" rows={3} value={what} onChange={(e) => setWhat(e.target.value)} aria-invalid={tried && !what.trim() || undefined} placeholder={tr("例如：用户要整理会议录音或逐字稿时，提取决定和待办。")} className="max-h-96 min-h-24" />
          {tried && !what.trim() ? <FieldError>{tr("请描述需要完成的工作")}</FieldError> : <FieldDescription>{tr("描述技能的适用场景，Stevin 会据此判断何时使用。")}</FieldDescription>}
        </Field>
        <Section title={tr("文件")}>
          <FilesEditor main={body} onMain={setBody} mainLabel={tr("完整说明")} refs={refs} onRefs={setRefs} bleed={false} />
        </Section>
      </DetailGrid>
    </div>
  )
}

// A skill's own page (#skills/meeting-notes), as the live one: its tile and name, on or off as
// a grey pill; 概况 is what it does, its reference files and the Feishu data it reads at the
// side; 文件 is what Stevin reads (SKILL.md and the references), edited in place: a change
// floats 放弃修改 / 保存 at the foot of the window.
function SkillDetail({ s, onToggle, onSave, onDuplicate }: { s: Skill; onToggle: (on: boolean) => void; onSave: (p: Partial<Skill>) => void; onDuplicate: () => void }) {
  const [tab, setTab] = useState<"overview" | "files">("overview")
  const [opened, setOpened] = useState<string>()
  // The files written for this skill; a seeded one only counts its references, so each gets a file to show.
  const files = useMemo<Ref[]>(() => s.files ? s.files.map((f, i) => ({ key: i, ...f }))
    : Array.from({ length: s.refs }, (_, i) => ({ key: i, name: `references/part-${i + 1}.md`, text: tr("# 补充资料 {0}\n\n按需读取的参考内容。", [i + 1]) })), [s.files, s.refs])
  const [edit, setEdit] = useState<{ doc: string; refs: Ref[] } | null>(null)
  const saved = { doc: docOf(s), refs: files }
  const draft = edit ?? saved
  const dirty = !!edit && (edit.doc !== saved.doc || JSON.stringify(edit.refs.map((r) => [r.name, r.text])) !== JSON.stringify(saved.refs.map((r) => [r.name, r.text])))
  const guard = useDraftGuard(dirty)
  const saveEdit = () => {
    if (!edit) return
    const kept = edit.refs.filter((r) => r.name.trim()).map((r) => ({ name: r.name.trim(), text: r.text }))
    guard.commit(() => onSave({ doc: edit.doc, refs: kept.length, files: kept }))
    setEdit(null)
    toast.success(tr("已保存"), { description: s.title || s.name })
  }
  const personal = s.team === undefined
    ? s.section === "mine" || s.section === "others"
    : !s.team
  return (
    <div className="flex flex-col gap-8">
      <DetailHead
        media={<Lightbulb className="size-5" />}
        title={s.title || s.name}
        meta={<><span>{personal ? s.owner ? tr("{0} 的个人技能", [s.owner]) : tr("个人技能") : tr("团队技能")}</span><span>{s.what}</span></>}
        status={{ tone: s.on ? "ok" : "idle", label: s.on ? tr("已启用") : tr("已停用") }}
        actions={<HeadMore>
          <DropdownMenuItem onSelect={onDuplicate}><Copy />{tr("复制一份")}</DropdownMenuItem>
          {/* No switch on the page, as the live one; one that is off can still be put back on. */}
          {!s.on && <DropdownMenuItem onSelect={() => onToggle(true)}><Power />{tr("启用")}</DropdownMenuItem>}
        </HeadMore>}
      />
      {!s.on && <InfoPanel title={tr("本工作区已停用")} body={tr("具有技能管理权限的成员启用后，Stevin 才会使用此技能。")} />}
      <DetailTabs className="-mt-3 -mb-2" value={tab} onValueChange={(t) => { setOpened(undefined); setTab(t) }} label={tr("技能")} tabs={[{ id: "overview", label: tr("概况") }, { id: "files", label: tr("文件") }]} />
      {tab === "files" ? (
        <div className="flex flex-col gap-3">
          {dirty && <TopBar slot="actions"><EditActions saveLabel={tr("保存")} onCancel={() => guard.discard(() => setEdit(null))} onSave={saveEdit} /></TopBar>}
          <FilesEditor key={opened ?? ""} main={draft.doc} onMain={(doc) => setEdit({ ...draft, doc })} mainLabel="SKILL.md" refs={draft.refs} onRefs={(refs) => setEdit({ ...draft, refs })} open={opened} startReading />
        </div>
      ) : <DetailGrid className="gap-x-12 gap-y-8" aside={
        <Facts>
          <Prop label={tr("来源")}>{personal && s.owner ? tr("{0} 的个人技能", [s.owner]) : tr("本工作区")}</Prop>
          <Prop label={tr("权限")}>
            {s.access.length ? <div className="flex flex-wrap gap-1.5">{s.access.map((a) => <FactTag key={a}><ShieldCheck />{a}</FactTag>)}</div>
              : <span className="text-muted-foreground">{tr("这个技能不读取任何飞书数据。")}</span>}
          </Prop>
          <Prop label={tr("更新于")}><span className="tabular-nums">{dayOf(new Date(2026, 9, 14 + (s.id.length % 10)), false)}</span></Prop>
        </Facts>
      }>
        <p className="max-w-3xl text-sm leading-6 [overflow-wrap:anywhere]">{s.what}</p>
        <Section title={tr("技能|技能详情")}>
          <Panel role="list">
            <PanelRow role="listitem" className="p-0">
              <button type="button" className="flex min-h-12 w-full min-w-0 items-center gap-3 py-2 text-left outline-none focus-visible:underline" onClick={() => { setOpened(undefined); setTab("files") }}>
                <FileText className="size-4 shrink-0 text-muted-foreground" />
                <span className="max-w-[40%] shrink-0 truncate">{s.name}</span>
                <span className="min-w-0 flex-1 truncate text-muted-foreground">{s.what}</span>
                <ChevronRight className="ml-auto size-4 shrink-0 text-muted-foreground" />
              </button>
            </PanelRow>
          </Panel>
        </Section>
      </DetailGrid>}
    </div>
  )
}
