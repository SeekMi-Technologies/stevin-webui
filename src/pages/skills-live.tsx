// The skills page on core's data. The list is the team's skills (the repository's, and any an
// administrator published) and your own; an administrator also sees everyone else's personal
// ones, to publish. A skill's page is /customize?tab=skills&details=<publisher>/<name>: its SKILL.md, reference files,
// revisions, and — for someone who may write it — edit, enable, roll back, publish, delete.
import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { ArrowRight, ArrowUpRight, Blocks, Calendar, Check, ChevronRight, Code, Code2, Copy, CirclePause, CirclePlay, Eye, FileText, Globe, History, Lightbulb, Mail, MessageSquare, Plus, Power, Presentation, RefreshCw, RotateCw, Share2, ShieldCheck, Sparkles, Table2, Trash2, Upload, Users, X } from "lucide-react"
import { toast } from "@/lib/toast"

import { CustomizeAdd } from "@/components/customize-add"
import { LiveCustomMcpDialog } from "@/pages/mcps-live"
import { scrollToAvailableWhenReady } from "@/components/customize"
import { Markdown } from "@/components/markdown"
import { DetailGrid, DetailHead, DetailTabs, EditActions, Facts, FactTag, HeadMore, InfoPanel, Panel, PanelRow, Prop, Section, useListed } from "@/components/detail"
import { MenuSelect } from "@/components/menu-select"
import { useDraftGuard } from "@/components/draft-guard"
import { byName, IconTip, ListIcons, ListSearch, ListSort, ListToolbar, useListTools } from "@/components/list-toolbar"
import { flagged, ItemRow, ListSection, RowMenu } from "@/components/page-table"
import { LogoTile } from "@/components/logo-tile"
import { NoMatch, PageEmpty } from "@/components/list-states"
import { SETTING_ICON_BUTTON } from "@/components/settings"
import { TopBar } from "@/components/top-bar"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { Spinner } from "@/components/ui/spinner"
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { Textarea } from "@/components/ui/textarea"
import { lang, tr } from "@/i18n"
import { api, ApiError, errorText } from "@/lib/api"
import { usePersonName } from "@/lib/people"
import { integrationsListQuery, skillsListQuery } from "@/lib/customize-queries"
import { navigate, urlOf } from "@/lib/router"
import {
  mergeUploadedRefs,
  normalizeSkillRefPath,
  skillApi,
  skillDisplayTitle,
  skillIconKind,
  skillIssue,
  skillPath,
  skillReadableMain,
  validateSkillRefs,
  type SkillDetail,
  type SkillIconKind,
  type SkillIssue,
  type SkillRefIssue,
  type SkillRefValidation,
  type SkillRow,
} from "@/lib/skills"
import { When } from "@/components/when"
import { brand, cn, ICON_LINK, MUTED_LINK, WRAP_LINK } from "@/lib/utils"
import { useSession, warm } from "@/session"
import { LoadError, SectionedListSkeleton } from "@/components/list-states"
import { DetailSkeleton } from "@/components/detail"
import { ScrollBox } from "@/components/scroll-box"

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

const skillQuery = (id: { publisher: string; name: string }, owner: string) => ({ queryKey: ["skills", "one", id.publisher, id.name, owner, lang], queryFn: () => api<SkillDetail>(`${skillApi(id, owner)}${owner ? "&" : "?"}lang=${lang}`) })
const ownerParam = () => new URLSearchParams(window.location.search).get("owner") ?? ""
const githubSource = (url: string) => {
  try {
    const parsed = new URL(url)
    if (parsed.hostname !== "github.com") return null
    const [owner, repo, ...path] = parsed.pathname.split("/").filter(Boolean)
    if (!owner || !repo) return null
    return { repo: `${owner}/${repo}`, url: path.length ? url : `https://github.com/${owner}/${repo}` }
  } catch {
    return null
  }
}

// A write core answers with 428 needs the person to confirm what it ships (.py helpers that run
// in every member's sandbox): ask, then send it again with confirm_code.
function useConsent() {
  const [ask, setAsk] = React.useState<{ detail: string; retry: () => void } | null>(null)
  const [pending, setPending] = React.useState(false)
  const guard = <T,>(run: (confirm: boolean) => Promise<T>, done: (r: T) => void) => {
    const send = (confirm: boolean, failed: (e: unknown) => void) => {
      setPending(true)
      void run(confirm).then(done, failed).finally(() => setPending(false))
    }
    send(false, (e) => {
      if (e instanceof ApiError && e.status === 428) setAsk({ detail: typeof e.detail === "string" ? e.detail : "", retry: () => send(true, (e2) => toast.error(errorText(e2))) })
      else toast.error(errorText(e))
    })
  }
  const dialog = (
    <AlertDialog open={!!ask} onOpenChange={(o) => !o && setAsk(null)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{tr("此技能包含可执行代码")}</AlertDialogTitle>
          <AlertDialogDescription>{ask?.detail || tr("其中包含的 .py 脚本将部署到所有成员的沙箱环境中，请确认来源可信后再继续。")}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{tr("取消")}</AlertDialogCancel>
          <AlertDialogAction onClick={() => { const a = ask; setAsk(null); a?.retry() }}>{tr("确认并继续")}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
  return { guard, dialog, pending }
}

function RemoveSkillDialog<S extends { name: string; required_by: string[] }>({ skill, onClose, onConfirm }: { skill: S | null; onClose: () => void; onConfirm: (skill: S) => void }) {
  if (!skill) return null
  return (
    <AlertDialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{tr("移除 {0}？", [skill.name])}</AlertDialogTitle>
          <AlertDialogDescription>{skill.required_by.length ? tr("有自动化或插件依赖它：{0}。", [skill.required_by.join("、")]) : tr("Stevin 之后不会再用它。")}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{tr("取消")}</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={() => { onClose(); onConfirm(skill) }}>{tr("移除")}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

function stateOfSkill(s: { enabled: boolean }, issue: SkillIssue | null): { tone: "ok" | "idle" | "warn" | "bad"; label: string } {
  if (issue?.kind === "invalid") return { tone: "bad", label: tr("无法使用") }
  if (issue?.kind === "disconnected") return { tone: "warn", label: tr("{0} 连接已断开", [issue.provider.title]) }
  if (issue) return { tone: "warn", label: tr("需要重新授权") }
  return s.enabled ? { tone: "ok", label: tr("已启用") } : { tone: "idle", label: tr("已停用") }
}

function issueAction(issue: SkillIssue, onFiles: () => void) {
  if (issue.kind === "invalid") return { label: tr("查看"), onClick: onFiles }
  return { label: issue.kind === "disconnected" ? tr("重新连接") : tr("去授权"), onClick: () => navigate(`integrations/${issue.provider.id}`) }
}

function SkillIssuePanel({ issue, onFiles }: { issue: SkillIssue; onFiles: () => void }) {
  const state = stateOfSkill({ enabled: true }, issue)
  const action = issueAction(issue, onFiles)
  const actions = <Button size="sm" onClick={action.onClick}>{action.label}</Button>
  if (issue.kind === "invalid") return <InfoPanel stacked tone="bad" title={state.label} body={tr("技能文件有问题，检查并修正后即可继续使用。")} actions={actions} />
  const { title } = issue.provider
  return (
    <InfoPanel stacked tone="warn" title={state.label}
      body={issue.kind === "disconnected" ? tr("这个技能需要 {0}，重新连接后即可继续使用。", [title]) : tr("{0} 缺少这个技能需要的权限，授权后即可继续使用。", [title])}
      actions={actions} />
  )
}

export function LiveSkillsPage({ sub }: { sub?: string }) {
  if (sub && sub !== "new") {
    const [publisher, name, edit] = sub.split("/")
    if (publisher && name) return <LiveSkill key={sub} publisher={publisher} name={decodeURIComponent(name)} startEditing={edit === "edit"} />
  }
  return <LiveSkillList creating={sub === "new"} />
}

function LiveSkillList({ creating }: { creating: boolean }) {
  const personName = usePersonName()
  const [customMcp, setCustomMcp] = React.useState(false)
  const { can, me } = useSession()
  const queries = useQueryClient()
  const list = useQuery(skillsListQuery(lang))
  const plugins = useQuery({ ...integrationsListQuery(lang), enabled: can("integrations:read") })
  const data = list.data
  const admin = me.scopes["skills:write"] === "all"
  // A row keeps the section it came from: two people may each have a personal skill of one name.
  type Section = "team" | "mine" | "others"
  type Row = SkillRow & { section: Section }
  const inSection = (rows: SkillRow[] | undefined, section: Section): Row[] => (rows ?? []).map((s) => ({ ...s, section }))
  const allRows = [...inSection(data?.team, "team"), ...inSection(data?.mine, "mine"), ...inSection(data?.others, "others")]
  const tools = useListTools<Row>(allRows, (s) => `${s.title ?? ""} ${s.name} ${brand(s.blurb)} ${s.section === "others" ? `${s.owner} ${personName(s.owner)}` : ""}`, byName((s: Row) => s.title || s.name))
  const sectionRows = (section: Section) => tools.rows.filter((s) => s.section === section)
  const [expanded, setExpanded] = React.useState({ team: false, mine: false, others: false })
  const toggle = useMutation({
    mutationFn: (s: SkillRow) => api(`${skillApi(s)}/enabled`, { method: "PUT", body: { enabled: !s.enabled } }),
    onSuccess: (_, s) => toast.success(s.enabled ? tr("已停用 {0}", [s.name]) : tr("已启用 {0}", [s.name])),
    onError: (e) => toast.error(errorText(e)),
    onSettled: () => queries.invalidateQueries({ queryKey: ["skills"] }),
  })
  const [removing, setRemoving] = React.useState<Row | null>(null)
  const remove = useMutation({
    mutationFn: (s: SkillRow) => api(skillApi(s), { method: "DELETE" }),
    onSuccess: (_, s) => toast.success(tr("已移除 {0}", [s.name])),
    onError: (e) => toast.error(errorText(e)),
    onSettled: () => queries.invalidateQueries({ queryKey: ["skills"] }),
  })
  const sync = useMutation({
    mutationFn: () => api<{ sha: string }>("/api/skills/sync", { method: "POST" }),
    onSuccess: () => toast.success(tr("已同步，技能都是最新的")),
    onError: (e) => toast.error(errorText(e)),
    onSettled: () => queries.invalidateQueries({ queryKey: ["skills"] }),
  })
  const isOther = (s: Row) => s.section === "others"
  const urlForSkill = (s: Row) => urlOf(`skills/${skillPath(s)}`, isOther(s) ? `?owner=${encodeURIComponent(s.owner)}` : "")
  useListed("skills", tools.rows.map(urlForSkill))
  const open = (s: Row) => navigate(`skills/${skillPath(s)}`, { search: isOther(s) ? `?owner=${encodeURIComponent(s.owner)}` : "" })
  // Who may switch a row (core _may_write): `all` writes anything, `own` only their own
  // personal skill.
  const mayWrite = (s: Row) =>
    admin || (s.section === "mine" && me.scopes["skills:write"] === "own" && s.publisher === "person")
  const renderSection = (section: Section, title: string, rows = sectionRows(section)) => rows.length > 0 && (
    <ListSection id={section} title={title} count={rows.length} action={rows.length > 8 && !tools.searching
      ? <Button variant="ghost" size="sm" onClick={() => setExpanded((state) => ({ ...state, [section]: !state[section] }))}>{expanded[section] ? tr("收起") : tr("显示全部 {0} 个", [rows.length])}</Button> : undefined}>
      {rows.slice(0, tools.searching || expanded[section] ? rows.length : 8).map((s) => {
        const blurb = brand(s.blurb)
        const displayTitle = skillDisplayTitle(s.title, s.name)
        const meta = displayTitle !== s.name ? `${s.name} · ${blurb}` : blurb
        const Icon = SKILL_ICON[skillIconKind(s.name, section)]
        const issue = skillIssue(s, plugins.data?.integrations)
        return <ItemRow key={`${s.owner}:${s.resource_id}`} media={<LogoTile><Icon /></LogoTile>} title={displayTitle}
          {...flagged(stateOfSkill(s, issue), section === "others" ? `${personName(s.owner)} · ${meta}` : meta)}
          action={issue ? issueAction(issue, () => open(s)) : undefined}
          onOpen={() => open(s)} onIntent={() => warm(skillQuery(s, isOther(s) ? s.owner : ""))} menu={<RowMenu items={section === "others" || !mayWrite(s) ? [{ label: tr("查看详情"), icon: Eye, onSelect: () => open(s) }] : [
            { label: s.enabled ? tr("停用") : tr("启用"), icon: s.enabled ? CirclePause : CirclePlay, onSelect: () => toggle.mutate(s) },
            { label: tr("移除"), icon: Trash2, destructive: true, onSelect: () => setRemoving(s) },
          ]} />} />
      })}
    </ListSection>
  )

  if (list.error && !data) return (
    <LoadError title={tr("技能加载失败")} error={list.error} retry={() => void list.refetch()} />
  )
  return (
    <div className="flex flex-col gap-4">
      <ListToolbar>
        <ListIcons>
          {(!data || allRows.length > 0) && <>
            <ListSearch value={tools.q} onChange={tools.setQ} label={tr("搜索技能")} />
            <ListSort value={tools.sort} onValueChange={tools.setSort} options={byName((s: Row) => s.title || s.name)} />
          </>}
          {admin && (
            <IconTip label={tr("同步仓库")}>
              <Button variant="ghost" size="icon" aria-label={tr("同步仓库")} disabled={sync.isPending} onClick={() => sync.mutate()}>
                {sync.isPending ? <Spinner aria-hidden="true" /> : <RefreshCw />}
              </Button>
            </IconTip>
          )}
        </ListIcons>
        <CustomizeAdd canAddMcp={can("resources:write")} canAddSkill={can("skills:write")} onAddMcp={() => setCustomMcp(true)} />
      </ListToolbar>
      {!data ? <SectionedListSkeleton rows={6} cards={0} /> : !allRows.length && !tools.searching ? (
        <PageEmpty title={tr("还没有技能")} description={tr("创建技能，定义 Stevin 处理特定任务的标准流程与规范。")}>
          {can("skills:write") && <Button variant="secondary" onClick={() => navigate("skills/new")}><Plus data-icon="inline-start" />{tr("新建技能")}</Button>}
        </PageEmpty>
      ) : tools.searching && !tools.rows.length ? <NoMatch>{tr("没有与「{0}」匹配的技能", [tools.q.trim()])}</NoMatch> : (
        <div className="flex flex-col gap-6">
          {renderSection("team", tr("团队技能|分组"))}
          {sectionRows("mine").length ? renderSection("mine", tr("我的技能")) : !tools.searching && (
            <ListSection id="mine" title={tr("我的技能")} count={0}>
              <p className="text-sm text-muted-foreground">{tr("你还没有自己的技能。")} {can("skills:write") && <button type="button" className={cn(ICON_LINK, "rounded-sm align-bottom outline-none focus-visible:outline-1 focus-visible:outline-info-border")} onClick={() => navigate("skills/new")}>{tr("新建技能")}<ArrowRight /></button>}</p>
            </ListSection>
          )}
          {renderSection("others", tr("成员的技能"))}
          {data.repo && !!data.team.length && <p className="text-xs text-muted-foreground">{tr("团队技能来自仓库")} <a className={cn("font-medium", MUTED_LINK)} href={`https://github.com/${data.repo}`} target="_blank" rel="noopener">{data.repo}<ArrowUpRight className="ml-0.5 inline size-3.5" /></a></p>}
        </div>
      )}
      <RemoveSkillDialog skill={removing} onClose={() => setRemoving(null)} onConfirm={(s) => remove.mutate(s)} />
      {creating && can("skills:write") && <NewSkillDialog />}
      <LiveCustomMcpDialog open={customMcp} onOpenChange={setCustomMcp} navigateOnSuccess={false} onBrowseAvailable={() => { navigate("mcps"); scrollToAvailableWhenReady() }} />
    </div>
  )
}

const REVISIONS_SHOWN = 5

function refValidationReason(validation: SkillRefValidation): string | undefined {
  if (validation.ok) return undefined
  const first = validation.issues[0]
  if (!first) return undefined
  return first.kind === "empty"
    ? tr("请填写所有参考文件的路径")
    : tr("存在重复的参考文件路径：{0}", [first.path])
}

function refIssueMessage(issue: SkillRefIssue): string {
  return issue.kind === "empty"
    ? tr("请填写文件路径，或移除此未命名文件。")
    : tr("路径「{0}」与另一个参考文件重复，请修改路径或移除重复文件。", [issue.path])
}

function LiveSkill({ publisher, name, startEditing }: { publisher: string; name: string; startEditing: boolean }) {
  const queries = useQueryClient()
  const owner = ownerParam()
  const personName = usePersonName()
  const id = { publisher, name }
  const detail = useQuery(skillQuery(id, owner))
  const skillsIndex = useQuery(skillsListQuery(lang))
  const refresh = () => queries.invalidateQueries({ queryKey: ["skills"] })
  const consent = useConsent()
  const [edit, setEdit] = React.useState<{ content: string; refs: { key: number; name: string; text: string }[] } | null>(null)
  const [focusRef, setFocusRef] = React.useState<{ key: number; tick: number } | null>(null)
  const [removing, setRemoving] = React.useState(false)
  const [allRevisions, setAllRevisions] = React.useState(false)
  const [tab, setTab] = React.useState<"overview" | "files">(startEditing ? "files" : "overview")
  // Which reference file the 文件 tab opens on: the one whose row was chosen in 概况.
  const [opened, setOpened] = React.useState<string>()
  const s = detail.data
  const { can } = useSession()
  const plugins = useQuery({ ...integrationsListQuery(lang), enabled: can("integrations:read") })
  // The files as they are saved, in the editor's shape; `edit` is that with the member's changes.
  const saved = React.useMemo(() => ({ content: s?.content ?? "", refs: (s?.ref_files ?? []).map((f, i) => ({ key: i, name: f.name, text: f.text })) }), [s])
  const draft = edit ?? saved
  const dirty = !!edit && (edit.content !== saved.content || JSON.stringify(edit.refs.map((r) => [r.name, r.text])) !== JSON.stringify(saved.refs.map((r) => [r.name, r.text])))
  const guard = useDraftGuard(dirty)
  const act = useMutation({
    mutationFn: ({ path, method = "POST", body }: { path: string; method?: "POST" | "PUT" | "DELETE"; body?: unknown; done?: string }) => api(path, { method, body }),
    onSuccess: (_, { done }) => { if (done) toast.success(done) },
    onError: (e) => toast.error(errorText(e)),
    onSettled: refresh,
  })
  // Another version replaces the files (切回这个版本, 跟随仓库最新版本). A draft written against the
  // old ones would save over them whole, so it is given up first: asked when it has changes.
  const replaceFiles = (to: Parameters<typeof act.mutate>[0]) => guard.discard(() => { setEdit(null); act.mutate(to) }, {
    title: tr("放弃未保存的修改？"), description: tr("切换版本会换掉这个技能的文件，「文件」页里还没保存的修改将被丢弃。"), cancel: tr("继续编辑"), confirm: tr("放弃修改并切换"),
  })

  if (detail.error && !s) return (
    <LoadError title={detail.error instanceof ApiError && detail.error.status === 404 ? tr("未找到该技能") : tr("技能加载失败")} error={detail.error} />
  )
  if (!s) return <DetailSkeleton />
  const issue = skillIssue(s, plugins.data?.integrations)
  const personal = s.publisher === "person"
  const personalOwner = s.owner || owner
  const current = s.revisions.find((r) => r.active)
  const github = githubSource(s.url)
  const repo = skillsIndex.data?.repo.replace(/^github\.com\//, "") || github?.repo
  const repositoryUrl = github?.url || (repo ? `https://github.com/${repo}` : undefined)
  // Another member's personal skill (?owner=): core reads, edits and publishes it for an
  // administrator, but its switch, rollback, unpin and delete only address the caller's own —
  // offering them here would act on the administrator's skill of the same name.
  const foreign = !!owner
  const refCheck = validateSkillRefs(draft.refs)
  const saveReason = refValidationReason(refCheck)
  const focusFirstIssue = () => {
    const first = refCheck.issues[0]
    if (first) setFocusRef((prev) => ({ key: first.key, tick: (prev?.tick ?? 0) + 1 }))
    if (saveReason) toast.error(saveReason)
  }
  const save = () => {
    if (!edit) return
    const check = validateSkillRefs(edit.refs)
    if (!check.ok) {
      const first = check.issues[0]
      if (first) setFocusRef((prev) => ({ key: first.key, tick: (prev?.tick ?? 0) + 1 }))
      const msg = refValidationReason(check)
      if (msg) toast.error(msg)
      return
    }
    consent.guard(
      (confirm) => api<SkillRow>(skillApi(s, owner), { method: "PUT", body: { content: edit.content, refs: check.files, confirm_code: confirm } }),
      () => { guard.commit(() => setEdit(null)); toast.success(tr("已保存"), { description: tr("已存为新版本并立即生效。") }); void refresh() },
    )
  }
  const publish = () => consent.guard(
    (confirm) => api<SkillRow>(`${skillApi(s)}/publish${owner ? `?owner=${encodeURIComponent(owner)}` : ""}`, { method: "POST", body: { confirm_code: confirm } }),
    (row) => { toast.success(tr("已发布为团队技能"), { description: row.name }); void refresh(); navigate(`skills/${skillPath(row)}`) },
  )

  return (
    <div className="flex flex-col gap-8">
      <DetailHead
        media={<Lightbulb className="size-5" />}
        title={s.title || s.name}
        meta={<><span>{personal ? s.owner ? tr("{0} 的个人技能", [personName(s.owner)]) : tr("个人技能") : tr("团队技能")}</span><span>{brand(s.blurb)}</span></>}
        status={issue ? undefined : stateOfSkill(s, issue)}
        actions={s.writable ? <>
          <HeadMore>
            {personal && s.can_team && <DropdownMenuItem onSelect={publish}><Share2 />{tr("发布为团队技能")}</DropdownMenuItem>}
            {s.pinned && s.can_team && !foreign && <DropdownMenuItem onSelect={() => replaceFiles({ path: `${skillApi(s)}/unpin`, done: tr("已取消固定，跟随仓库最新版本") })}><RotateCw />{tr("跟随仓库最新版本")}</DropdownMenuItem>}
            {/* No switch on the page: taking it off is removing it. One that was switched off before can still be put back on. */}
            {!s.enabled && !foreign && <DropdownMenuItem onSelect={() => act.mutate({ path: `${skillApi(s)}/enabled`, method: "PUT", body: { enabled: true }, done: tr("已启用 {0}", [s.name]) })}><Power />{tr("启用")}</DropdownMenuItem>}
            {(personal || s.can_team) && !foreign && <><DropdownMenuSeparator /><DropdownMenuItem variant="destructive" onSelect={() => setRemoving(true)}><Trash2 />{tr("移除")}</DropdownMenuItem></>}
          </HeadMore>
        </> : undefined}
      />
      {issue && <SkillIssuePanel issue={issue} onFiles={() => { setOpened(undefined); setTab("files") }} />}
      {!s.enabled && <InfoPanel title={tr("本工作区已停用")} body={tr("具有技能管理权限的成员启用后，Stevin 才会使用此技能。")} />}
      {/* 概况 is what the skill is and what it may touch; 文件 is what Stevin reads, and where it is edited: no separate edit state. */}
      <DetailTabs className="-mt-3 -mb-2" value={tab} onValueChange={(t) => { setOpened(undefined); setTab(t) }} label={tr("技能")} tabs={[{ id: "overview", label: tr("概况") }, { id: "files", label: tr("文件") }]} />
      {tab === "files" ? (
        s.writable && s.content ? (
          <div className="flex flex-col gap-3">
            {dirty && <TopBar slot="actions"><EditActions saveLabel={tr("保存")} onCancel={() => guard.discard(() => setEdit(null))} onSave={save} onBlocked={focusFirstIssue} reason={saveReason} /></TopBar>}
            <FilesEditor key={opened ?? ""} main={draft.content} onMain={(content) => setEdit({ ...draft, content })} mainLabel="SKILL.md" refs={draft.refs} onRefs={(refs) => setEdit({ ...draft, refs })} open={opened} startReading={!startEditing} focusRef={focusRef} />
          </div>
        ) : <div className="flex flex-col gap-3">
          <p className="text-xs text-muted-foreground">{!s.writable ? tr("你只能查看此技能的文件。") : tr("暂时无法编辑此技能的文件。")}</p>
          <FilesEditor key={opened ?? ""} main={skillReadableMain(s)} mainLabel="SKILL.md" refs={saved.refs} open={opened} startReading />
        </div>
      ) : <DetailGrid className="gap-x-12 gap-y-8" aside={
        <Facts>
          <Prop label={tr("来源")}>{personal
            ? personalOwner ? <span>{tr("{0} 的个人技能", [personName(personalOwner)])}</span> : <span>{tr("本工作区")}</span>
            : repositoryUrl && repo
              ? <a className={WRAP_LINK} href={repositoryUrl} target="_blank" rel="noopener"><span>github.com/{repo.slice(0, repo.lastIndexOf("/") + 1)}</span><span className="whitespace-nowrap">{repo.slice(repo.lastIndexOf("/") + 1)}<ArrowUpRight /></span></a>
              : <span>{tr("本工作区")}</span>}
          </Prop>
          <Prop label={tr("权限")}>
            {s.scopes.length ? <div className="flex flex-wrap gap-1.5">{s.scopes.map((a) => <FactTag key={a} className="font-mono"><ShieldCheck />{a}</FactTag>)}</div>
              : <span className="text-muted-foreground">{tr("这个技能不读取任何飞书数据。")}</span>}
          </Prop>
          {current && <Prop label={tr("版本")}><span className="whitespace-nowrap"><span className="font-mono">{current.revision.slice(0, 10)}</span> <span className="text-xs text-muted-foreground">(<When value={current.created} none={current.created} dateOnly className="text-muted-foreground tabular-nums" />)</span></span></Prop>}
          {s.required_by.length > 0 && <Prop label={tr("依赖此技能的项目")}><div className="flex flex-wrap gap-1.5">{s.required_by.map((n) => <FactTag key={n}>{n}</FactTag>)}</div></Prop>}
        </Facts>
      }>
          {s.blurb && <p className="max-w-3xl text-sm leading-6 [overflow-wrap:anywhere]">{brand(s.blurb)}</p>}
          <Section title={tr("技能|技能详情")}>
            <Panel role="list">
              <PanelRow role="listitem" className="p-0">
                <button type="button" className="flex min-h-12 w-full min-w-0 items-center gap-3 py-2 text-left outline-none focus-visible:underline" onClick={() => { setOpened(undefined); setTab("files") }}>
                  <FileText className="size-4 shrink-0 text-muted-foreground" />
                  <span className="max-w-[40%] shrink-0 truncate">{s.name}</span>
                  <span className="min-w-0 flex-1 truncate text-muted-foreground">{brand(s.blurb)}</span>
                  <ChevronRight className="ml-auto size-4 shrink-0 text-muted-foreground" />
                </button>
              </PanelRow>
            </Panel>
          </Section>
          {s.revisions.length > 1 && <Section title={tr("版本")} hint={tr("{0} 个", [s.revisions.length])}>
            <Panel role="list">
              {(allRevisions ? s.revisions : s.revisions.slice(0, REVISIONS_SHOWN)).map((r) => <PanelRow key={r.revision} role="listitem">
                <History className="size-4 shrink-0 text-muted-foreground" />
                <span className="font-mono text-xs">{r.revision.slice(0, 10)}</span>
                <When value={r.created} none={r.created} className="text-xs text-muted-foreground tabular-nums" />
                {r.active ? <FactTag className="ml-auto bg-background">{tr("当前")}</FactTag>
                  : s.writable && !foreign && <Button size="sm" variant="ghost" className="-mr-2 ml-auto" disabled={act.isPending} onClick={() => replaceFiles({ path: `${skillApi(s)}/revisions/${encodeURIComponent(r.revision)}/activate`, done: tr("已切回这个版本") })}>{tr("切回这个版本")}</Button>}
              </PanelRow>)}
            </Panel>
            {s.revisions.length > REVISIONS_SHOWN && <Button variant="secondary" size="sm" className="self-start" aria-expanded={allRevisions} onClick={() => setAllRevisions((v) => !v)}>{allRevisions ? tr("收起") : tr("显示全部 {0} 个", [s.revisions.length])}</Button>}
          </Section>}
      </DetailGrid>}
      <RemoveSkillDialog skill={removing ? s : null} onClose={() => setRemoving(false)} onConfirm={() => act.mutate({ path: skillApi(s), method: "DELETE", done: tr("已移除 {0}", [s.name]) }, { onSuccess: () => navigate("skills") })} />
      {consent.dialog}
    </div>
  )
}

export type Ref = { key: number; name: string; text: string }
// The frame's height: down to 24 above the window's foot, whatever is over it, so the page
// itself doesn't scroll and nothing is left empty under the frame. From md up; on a phone the
// file takes what the window has left under the head, the tabs and the list of files (and over
// the save bar, when there is one).
function useFill(min = 384, bottomOffset = 0) {
  const ref = React.useRef<HTMLDivElement>(null)
  const [height, setHeight] = React.useState<number>()
  React.useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const scroller = el.closest<HTMLElement>("[data-slot=scroll-area-viewport]")
    const fit = () => setHeight(Math.max(min, Math.floor(window.innerHeight - el.getBoundingClientRect().top - (scroller?.scrollTop ?? 0) - 24 - bottomOffset)))
    fit()
    const seen = new ResizeObserver(fit)
    if (el.parentElement) seen.observe(el.parentElement)
    window.addEventListener("resize", fit)
    return () => { seen.disconnect(); window.removeEventListener("resize", fit) }
  }, [min, bottomOffset])
  return [ref, { "--fill": height ? `${height}px` : "26rem", "--mobile-fill": `max(14rem, calc(100dvh - 25rem - ${bottomOffset}px))` } as React.CSSProperties] as const
}

// The skill's files in one frame: the list at the left (SKILL.md first, then the reference
// files: a path inside the skill and its text; uploads are read as text; .py files become
// helpers in the sandbox), the chosen file at the right, as text or, for Markdown, as it
// reads. Without onMain/onRefs it only shows them. With fit it fills the column it is in (a dialog). On a phone the list goes over the file.
export function FilesEditor({ main, onMain, mainLabel, refs, onRefs, open, startReading = false, bottomOffset = 0, bleed = true, fit = false, focusRef = null }: { main: string; onMain?: (text: string) => void; mainLabel: string; refs: Ref[]; onRefs?: (refs: Ref[]) => void; open?: string; startReading?: boolean; bottomOffset?: number; bleed?: boolean; fit?: boolean; focusRef?: { key: number; tick: number } | null }) {
  const upload = React.useRef<HTMLInputElement>(null)
  const [frame, fill] = useFill(384, bottomOffset)
  const [atState, setAtState] = React.useState<{ key: number | null; focusTick: number }>(() => ({
    key: refs.find((r) => r.name === open)?.key ?? null,
    focusTick: focusRef?.tick ?? 0,
  }))
  const at = focusRef && focusRef.tick > atState.focusTick ? focusRef.key : atState.key
  const setAt = (key: number | null) => setAtState({ key, focusTick: focusRef?.tick ?? atState.focusTick })
  const [reading, setReading] = React.useState(startReading)
  const [copiedFile, setCopiedFile] = React.useState(false)
  const [pendingUpload, setPendingUpload] = React.useState<{
    incoming: { name: string; text: string }[]
    conflicts: string[]
  } | null>(null)
  const next = () => Math.max(0, ...refs.map((r) => r.key)) + 1
  const file = refs.find((r) => r.key === at)
  const text = file ? file.text : main
  const set = (patch: Partial<Ref>) => onRefs?.(refs.map((r) => r.key === file!.key ? { ...r, ...patch } : r))
  const validation = React.useMemo(() => (onRefs ? validateSkillRefs(refs) : null), [onRefs, refs])
  const currentIssue = file && validation ? validation.issuesByKey[file.key] : undefined
  const markdown = !file || /\.(md|markdown)$/i.test(file.name)
  const row = (chosen: boolean) => cn("flex h-8 w-full min-w-0 items-center gap-2 rounded-md px-2 text-left font-mono text-xs outline-none hover:bg-muted focus-visible:ring-1 focus-visible:ring-info-border max-md:w-auto max-md:shrink-0", chosen && "bg-muted")
  const resolveUpload = (mode: "rename" | "replace") => {
    if (!pendingUpload || !onRefs) return
    let seq = next()
    const { refs: merged, focusKey } = mergeUploadedRefs(refs, pendingUpload.incoming, mode, () => seq++)
    onRefs(merged)
    if (focusKey !== null) setAt(focusKey)
    setPendingUpload(null)
  }
  return (
    <>
    {/* -mb-12: the page's own 72 under its last block would leave the frame short of the foot. With
        the save bar up the 48 comes off the height instead: under the margin the bar covers the last lines. */}
    <div ref={frame} style={fill} className={cn("flex min-w-0 overflow-hidden rounded-xl border max-md:flex-col", fit ? "min-h-0 flex-1" : bottomOffset ? "md:h-[calc(var(--fill)-3rem)]" : bleed ? "md:-mb-12 md:h-(--fill)" : "md:h-(--fill)")}>
      <div className="flex shrink-0 flex-col md:w-60 md:border-r max-md:border-b">
        <ScrollBox className="min-h-0 md:flex-1">
          <div role="tablist" aria-label={tr("文件")} aria-orientation="vertical" className="flex flex-col gap-0.5 p-2 max-md:flex-row max-md:overflow-x-auto">
            <button type="button" role="tab" aria-selected={!file} className={row(!file)} onClick={() => setAt(null)}><FileText className="size-4 shrink-0 text-muted-foreground" /><span className="truncate">SKILL.md</span></button>
            {refs.map((r) => {
              const issue = validation?.issuesByKey[r.key]
              return (
                <button key={r.key} type="button" role="tab" aria-selected={r.key === at} title={r.name || undefined} className={cn(row(r.key === at), issue && "text-destructive")} onClick={() => setAt(r.key)}>
                  <FileText className={cn("size-4 shrink-0", issue ? "text-destructive" : "text-muted-foreground")} />
                  <span className={cn("truncate", !r.name && "font-sans", !r.name && !issue && "text-muted-foreground")}>{r.name || tr("未命名")}</span>
                </button>
              )
            })}
          </div>
        </ScrollBox>
        {onRefs && <div className="flex items-center gap-1 border-t p-2">
          <Button variant="ghost" size="sm" className="min-w-0 flex-1 justify-start" onClick={() => { const key = next(); onRefs([...refs, { key, name: "", text: "" }]); setAt(key); setReading(false) }}><Plus data-icon="inline-start" />{tr("添加文件")}</Button>
          <IconTip label={tr("上传文件…")}><Button variant="ghost" size="icon-sm" aria-label={tr("上传文件…")} onClick={() => upload.current?.click()}><Upload /></Button></IconTip>
          <input ref={upload} type="file" multiple hidden onChange={async (e) => {
            const files = [...(e.target.files ?? [])]
            e.target.value = ""
            if (!files.length) return
            const incoming = await Promise.all(files.map(async (f) => ({ name: `references/${f.name}`, text: await f.text() })))
            const existingPaths = new Set(refs.map((r) => normalizeSkillRefPath(r.name)).filter(Boolean))
            const seenIncoming = new Set<string>()
            const conflicts: string[] = []
            for (const item of incoming) {
              const p = normalizeSkillRefPath(item.name)
              if ((existingPaths.has(p) || seenIncoming.has(p)) && !conflicts.includes(p)) {
                conflicts.push(p)
              }
              seenIncoming.add(p)
            }
            if (conflicts.length > 0) {
              setPendingUpload({ incoming, conflicts })
              return
            }
            let seq = next()
            const added = incoming.map((item) => ({ key: seq++, name: item.name, text: item.text }))
            onRefs([...refs, ...added]); setAt(added[0].key)
          }} />
        </div>}
      </div>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="flex h-12 shrink-0 items-center gap-2 pr-2 pl-4">
          {file && onRefs ? <Input key={file.key} value={file.name} onChange={(e) => set({ name: e.target.value })} placeholder="references/notes.md" aria-label={tr("文件名")} aria-invalid={!!currentIssue || undefined} autoFocus={!file.name} className="h-8 max-w-sm min-w-0 font-mono text-xs md:text-xs" />
            : <span className="truncate font-mono text-xs text-muted-foreground">{file ? file.name : mainLabel}</span>}
          {file?.name.endsWith(".py") && <FactTag>{tr("沙箱脚本")}</FactTag>}
          <span className="ml-auto shrink-0 text-xs text-muted-foreground tabular-nums"><span className="max-sm:hidden">{tr("{0} 行", [text.split("\n").length])}</span></span>
          <IconTip label={copiedFile ? tr("已复制") : tr("复制")}>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={tr("复制")}
              className="text-muted-foreground hover:text-foreground"
              onClick={() => {
                void (async () => {
                  try {
                    await navigator.clipboard.writeText(text)
                    setCopiedFile(true)
                    toast.success(tr("已复制"))
                    window.setTimeout(() => setCopiedFile(false), 1800)
                  } catch {
                    toast.error(tr("复制失败，请重试"))
                  }
                })()
              }}
            >
              {copiedFile ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
            </Button>
          </IconTip>
          {markdown && (
            <ToggleGroup type="single" size="sm" spacing={0.5} value={reading ? "read" : "edit"} onValueChange={(v) => { if (v) setReading(v === "read") }} aria-label={tr("显示方式")} className="shrink-0 rounded-lg bg-muted p-0.5">
              {([{ value: "read", label: tr("预览"), icon: Eye }, { value: "edit", label: onMain ? tr("编辑") : tr("源文件"), icon: Code }] as const).map(({ value, label, icon: Icon }) => (
                <ToggleGroupItem key={value} value={value} title={label} aria-label={label} className="h-7 w-8 min-w-0 rounded-md px-0 text-muted-foreground hover:bg-transparent data-[state=on]:bg-background data-[state=on]:text-foreground data-[state=on]:shadow-xs"><Icon /></ToggleGroupItem>
              ))}
            </ToggleGroup>
          )}
          {file && onRefs && <IconTip label={tr("移除 {0}", [file.name || tr("这个文件")])}><Button variant="ghost" size="icon-sm" aria-label={tr("移除 {0}", [file.name || tr("这个文件")])} className="text-muted-foreground hover:text-destructive" onClick={() => { onRefs(refs.filter((r) => r.key !== file.key)); setAt(null) }}><Trash2 /></Button></IconTip>}
        </div>
        {currentIssue && (
          <p role="alert" className="border-y border-destructive/20 bg-destructive/5 px-4 py-1.5 text-xs text-destructive">
            {refIssueMessage(currentIssue)}
          </p>
        )}
        {markdown && reading
          ? <ScrollBox className={cn("min-h-0 flex-1", !fit && "max-md:flex-none max-md:h-(--mobile-fill)")}><Markdown text={text.replace(/^---\n[\s\S]*?\n---\n?/, "")} className="px-4 pb-4" /></ScrollBox>
          : <ScrollBox className={cn("min-h-0 flex-1", !fit && "max-md:flex-none max-md:h-(--mobile-fill)")}>
            <div className="relative min-h-full min-w-0">
              <div aria-hidden="true" className="grid grid-cols-[2.5rem_minmax(0,1fr)] font-mono text-xs leading-relaxed">
                {text.split("\n").map((line, index) => {
                  const heading = /^#{1,6} /.test(line)
                  const delimiter = line.trim() === "---"
                  return (
                    <React.Fragment key={index}>
                      <span className="select-none border-r px-2 text-right tabular-nums text-muted-foreground">{index + 1}</span>
                      <span className={cn("min-w-0 whitespace-pre-wrap break-words px-4", heading && "text-info", delimiter && "text-muted-foreground")}>
                        {!line ? "\u200b" : line.startsWith(">") ? <><span className="text-muted-foreground">&gt;</span>{line.slice(1)}</> : line}
                      </span>
                    </React.Fragment>
                  )
                })}
              </div>
              <Textarea key={file?.key ?? "main"} value={text} readOnly={!onMain} onChange={(e) => file ? set({ text: e.target.value }) : onMain?.(e.target.value)} aria-label={file ? tr("{0} 的内容", [file.name || tr("这个文件")]) : mainLabel} spellCheck={false}
                className="absolute inset-y-0 right-0 left-10 h-full min-h-0 w-auto resize-none overflow-hidden whitespace-pre-wrap break-words rounded-none border-0 bg-transparent px-4 pt-0 pb-4 font-mono text-xs leading-relaxed text-transparent caret-foreground [field-sizing:fixed] md:text-xs dark:bg-transparent" />
            </div>
          </ScrollBox>}
      </div>
    </div>
    <AlertDialog open={!!pendingUpload} onOpenChange={(open) => { if (!open) setPendingUpload(null) }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{tr("已有同名参考文件")}</AlertDialogTitle>
          <AlertDialogDescription>
            {tr("以下路径已存在：{0}。请选择改名保留两份，或替换现有文件内容。", [pendingUpload?.conflicts.join("、") ?? ""])}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{tr("取消")}</AlertDialogCancel>
          <Button variant="outline" onClick={() => resolveUpload("rename")}>{tr("改名保留两份")}</Button>
          <AlertDialogAction onClick={() => resolveUpload("replace")}>{tr("替换现有文件")}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    </>
  )
}

const NAME = /^[a-z0-9-]{1,64}$/
const TEMPLATE_BODY = tr("# 我的技能\n\n## 何时使用\n用户提到……的时候。\n\n## 步骤\n1. \n2. \n")

const dialogInput = "h-8 w-full rounded-lg border-transparent bg-secondary px-2.5 text-sm font-normal text-foreground focus-visible:border-info-border focus-visible:bg-background focus-visible:ring-0"

// 新建技能, in a dialog over the list (/skills/new): the name and 功能说明 become the SKILL.md
// frontmatter, then the instructions; personal unless an administrator makes it a team skill.
function NewSkillDialog() {
  const { me } = useSession()
  const admin = me.scopes["skills:write"] === "all"
  const [name, setName] = React.useState("")
  const [what, setWhat] = React.useState("")
  const [body, setBody] = React.useState(TEMPLATE_BODY)
  const [team, setTeam] = React.useState(false)
  const [refs, setRefs] = React.useState<Ref[]>([])
  const [focusRef, setFocusRef] = React.useState<{ key: number; tick: number } | null>(null)
  const [tried, setTried] = React.useState(false)
  const guard = useDraftGuard(!!name || !!what || body !== TEMPLATE_BODY || team || refs.length > 0)
  const consent = useConsent()
  const n = name.trim()
  const refCheck = validateSkillRefs(refs)
  const refReason = refValidationReason(refCheck)
  const reason = !n ? tr("请输入技能名称") : !NAME.test(n) ? tr("名称只能用小写字母、数字和 -。") : !what.trim() ? tr("请描述该技能的用途") : refReason
  const handleBlocked = () => {
    setTried(true)
    if (!refCheck.ok && refCheck.issues[0]) {
      setFocusRef((prev) => ({ key: refCheck.issues[0].key, tick: (prev?.tick ?? 0) + 1 }))
      if (refReason) toast.error(refReason)
    }
  }
  const create = () => {
    if (reason || consent.pending) return
    if (!refCheck.ok) {
      handleBlocked()
      return
    }
    // JSON's quoted string is a valid YAML double-quoted scalar: a ":" or "#" stays text.
    const content = `---\nname: ${n}\ndescription: ${JSON.stringify(what.trim().replace(/\s*\n+\s*/g, " "))}\n---\n${body}`
    consent.guard(
      (confirm) => api<SkillRow>("/api/skills", { method: "POST", body: { content, refs: refCheck.files, team, confirm_code: confirm } }),
      (row) => guard.commit(() => { toast.success(tr("技能已创建"), { description: row.name }); navigate(`skills/${skillPath(row)}`, { replace: true }) }),
    )
  }
  const nameInvalid = (tried || !!n) && !NAME.test(n)
  const whatInvalid = tried && !what.trim()
  const close = () => guard.discard(() => navigate("skills", { replace: true }))
  return (
    <Dialog open onOpenChange={(open) => { if (!open) close() }}>
      <DialogContent
        showCloseButton={false}
        className="flex h-[min(88vh,760px)] w-[calc(100%-2rem)] max-w-5xl! flex-col gap-0 overflow-hidden rounded-2xl p-0 max-sm:h-svh max-sm:w-full max-sm:max-w-full! max-sm:rounded-none"
      >
        <div className="flex shrink-0 items-center justify-between px-6 pt-5 pb-3 max-sm:px-4">
          <DialogTitle className="text-base font-semibold">{tr("新建技能")}</DialogTitle>
          <DialogDescription className="sr-only">{tr("创建技能，定义 Stevin 处理特定任务的标准流程与规范。")}</DialogDescription>
          <DialogClose asChild>
            <Button variant="ghost" size="icon-sm" className={cn(SETTING_ICON_BUTTON, "-mr-1.5")} aria-label={tr("关闭")}><X /></Button>
          </DialogClose>
        </div>
        <div className="grid shrink-0 grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-start gap-4 px-6 pb-4 max-sm:grid-cols-1 max-sm:px-4">
          <Field className="min-w-0 gap-1.5" data-invalid={nameInvalid || undefined}>
            <FieldLabel htmlFor="k-name">{tr("技能名称")}</FieldLabel>
            <Input id="k-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="deal-desk-helper" spellCheck={false} autoComplete="off" aria-invalid={nameInvalid || undefined} aria-describedby={nameInvalid ? "k-name-error" : undefined} className={dialogInput} />
            {nameInvalid && <FieldError id="k-name-error" className="text-xs">{n ? tr("名称只能用小写字母、数字和 -。") : tr("请输入技能名称")}</FieldError>}
          </Field>
          <Field className="min-w-0 gap-1.5" data-invalid={whatInvalid || undefined}>
            <FieldLabel htmlFor="k-what">{tr("功能说明")}</FieldLabel>
            <Textarea id="k-what" rows={1} value={what} onChange={(e) => setWhat(e.target.value)} placeholder={tr("这个技能能帮你做什么")} aria-invalid={whatInvalid || undefined} aria-describedby={whatInvalid ? "k-what-error" : undefined} className={cn(dialogInput, "max-h-24 min-h-8 resize-none py-[5px] leading-5 md:text-sm")} />
            {whatInvalid && <FieldError id="k-what-error" className="text-xs">{tr("请描述该技能的用途")}</FieldError>}
          </Field>
        </div>
        <div className="flex min-h-0 flex-1 flex-col px-6 max-sm:px-4">
          <FilesEditor fit main={body} onMain={setBody} mainLabel={`${n || "deal-desk-helper"}/SKILL.md`} refs={refs} onRefs={setRefs} focusRef={focusRef} />
        </div>
        <div className="flex shrink-0 items-center gap-2 px-6 pt-4 pb-5 max-sm:flex-wrap max-sm:px-4">
          {admin && (
            <MenuSelect
              value={team ? "team" : "mine"}
              onValueChange={(v) => setTeam(v === "team")}
              label={tr("可见范围")}
              className={cn(dialogInput, "w-36 hover:bg-secondary/80")}
              options={[
                { value: "mine", label: tr("个人技能") },
                { value: "team", label: tr("团队技能") },
              ]}
            />
          )}
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <EditActions saveLabel={tr("创建")} disabled={consent.pending} onCancel={close} onSave={create} onBlocked={handleBlocked} reason={reason} />
          </div>
        </div>
        {consent.dialog}
      </DialogContent>
    </Dialog>
  )
}
