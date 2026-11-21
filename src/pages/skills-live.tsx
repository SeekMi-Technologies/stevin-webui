// The skills page on core's data. The list is the team's skills (the repository's, and any an
// administrator published) and your own; an administrator also sees everyone else's personal
// ones, to publish. A skill's page is /customize?tab=skills&details=<publisher>/<name>: its SKILL.md, reference files,
// revisions, and — for someone who may write it — edit, enable, roll back, publish, delete.
import { useUrlState } from "@/lib/url-state"
import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { ChevronRight, CirclePause, CirclePlay, ExternalLink, Eye, FilePlus, History, Lightbulb, Plus, RefreshCw, RotateCw, Share2, ShieldCheck, Trash2, Upload, X } from "lucide-react"
import { toast } from "sonner"

import { CustomizeNav } from "@/components/customize"
import { Markdown } from "@/components/markdown"
import { Block, DetailGrid, DetailHead, EditActions, HeadEdit, HeadMore, Prop, SidePanel, useListed } from "@/components/detail"
import { useDraftGuard } from "@/components/draft-guard"
import { byName, FillerRows, IconTip, ListIcons, ListSearch, ListSort, ListTable, ListToolbar, LogoTile, NameCell, NoMatch, OpenableTableRow, PageEmpty, RowMenu, TablePager, useListTools, usePaged } from "@/components/page-table"
import { SETTING_ROWS, SettingRow } from "@/components/settings"
import { StatusBadge } from "@/components/status"
import { TopBar } from "@/components/top-bar"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { Card, CardContent } from "@/components/ui/card"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu"
import { FieldGroup } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Item, ItemActions, ItemContent, ItemGroup } from "@/components/ui/item"
import { Switch } from "@/components/ui/switch"
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { lang, tr } from "@/i18n"
import { api, ApiError, errorText } from "@/lib/api"
import { navigate, urlOf } from "@/lib/router"
import { skillApi, skillPath, type SkillDetail, type SkillRow, type SkillsView } from "@/lib/skills"
import { stamp } from "@/lib/tasks"
import { cn } from "@/lib/utils"
import { useSession } from "@/session"
import { ListSkeleton, LoadError } from "@/components/page-table"
import { DetailSkeleton } from "@/components/detail"
import { ScrollBox } from "@/components/scroll-box"

const ownerParam = () => new URLSearchParams(window.location.search).get("owner") ?? ""

// A write core answers with 428 needs the person to confirm what it ships (.py helpers that run
// in every member's sandbox): ask, then send it again with confirm_code.
function useConsent() {
  const [ask, setAsk] = React.useState<{ detail: string; retry: () => void } | null>(null)
  const guard = <T,>(run: (confirm: boolean) => Promise<T>, done: (r: T) => void) => {
    run(false).then(done, (e) => {
      if (e instanceof ApiError && e.status === 428) setAsk({ detail: typeof e.detail === "string" ? e.detail : "", retry: () => run(true).then(done, (e2) => toast.error(errorText(e2))) })
      else toast.error(errorText(e))
    })
  }
  const dialog = (
    <AlertDialog open={!!ask} onOpenChange={(o) => !o && setAsk(null)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{tr("这个技能带有代码")}</AlertDialogTitle>
          <AlertDialogDescription>{ask?.detail || tr("里面的 .py 辅助脚本会放进每个成员的沙箱。确认它们可信再继续。")}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{tr("取消")}</AlertDialogCancel>
          <AlertDialogAction onClick={() => { const a = ask; setAsk(null); a?.retry() }}>{tr("确认并继续")}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
  return { guard, dialog }
}

export function LiveSkillsPage({ sub }: { sub?: string }) {
  if (sub === "new") return <LiveNewSkill />
  if (sub) {
    const [publisher, name, edit] = sub.split("/")
    if (publisher && name) return <LiveSkill key={sub} publisher={publisher} name={decodeURIComponent(name)} startEditing={edit === "edit"} />
  }
  return <LiveSkillList />
}

function LiveSkillList() {
  const { can, me } = useSession()
  const queries = useQueryClient()
  const list = useQuery({ queryKey: ["skills", "list", lang], queryFn: () => api<SkillsView>(`/api/skills?lang=${lang}`) })
  const [view, setView] = useUrlState("view", "team")
  const data = list.data
  const admin = me.scopes["skills:write"] === "all"
  const rows = (view === "team" ? data?.team : view === "mine" ? data?.mine : data?.others) ?? []
  const tools = useListTools<SkillRow>(rows, (s) => `${s.title ?? ""} ${s.name} ${s.blurb}`, byName((s: SkillRow) => s.title || s.name))
  const paged = usePaged(tools.rows, `${view}|${tools.key}`, 50)
  const toggle = useMutation({
    mutationFn: (s: SkillRow) => api(`${skillApi(s)}/enabled`, { method: "PUT", body: { enabled: !s.enabled } }),
    onSuccess: (_, s) => toast(s.enabled ? tr("已停用 {0}", [s.name]) : tr("已启用 {0}", [s.name])),
    onError: (e) => toast.error(errorText(e)),
    onSettled: () => queries.invalidateQueries({ queryKey: ["skills"] }),
  })
  const sync = useMutation({
    mutationFn: () => api<{ sha: string }>("/api/skills/sync", { method: "POST" }),
    onSuccess: () => toast(tr("已同步，技能都是最新的")),
    onError: (e) => toast.error(errorText(e)),
    onSettled: () => queries.invalidateQueries({ queryKey: ["skills"] }),
  })
  const urlForSkill = (s: SkillRow) => urlOf(`skills/${skillPath(s)}`, view === "others" ? `?owner=${encodeURIComponent(s.owner)}` : "")
  useListed("skills", tools.rows.map(urlForSkill))
  const open = (s: SkillRow) => navigate(`skills/${skillPath(s)}`, { search: view === "others" ? `?owner=${encodeURIComponent(s.owner)}` : "" })
  // Who may switch a row (core _may_write): `all` writes anything, `own` only their own
  // personal skill.
  const mayWrite = (s: SkillRow) => admin || (me.scopes["skills:write"] === "own" && s.publisher === "person" && view === "mine")

  if (list.error && !data) return (
    <LoadError title={tr("技能加载失败")} error={list.error} retry={() => void list.refetch()} />
  )
  return (
    <div className="flex flex-col gap-4">
      <ListToolbar loading={!list.data} lead={<CustomizeNav current="skills" />} value={view} onValueChange={setView} tabs={[
        { value: "team", label: tr("团队技能"), count: data?.team.length ?? 0 },
        { value: "mine", label: tr("我的技能"), count: data?.mine.length ?? 0 },
        ...(data?.others ? [{ value: "others", label: tr("成员的技能"), count: data.others.length }] : []),
      ]}>
        <ListIcons>
          <ListSearch value={tools.q} onChange={tools.setQ} label={tr("搜索技能")} />
          <ListSort value={tools.sort} onValueChange={tools.setSort} options={byName((s: SkillRow) => s.title || s.name)} />
          {admin && (
            <IconTip label={tr("同步仓库")}>
              <Button variant="ghost" size="icon" aria-label={tr("同步仓库")} disabled={sync.isPending} onClick={() => sync.mutate()}>
                {sync.isPending ? <Spinner aria-hidden="true" /> : <RefreshCw />}
              </Button>
            </IconTip>
          )}
        </ListIcons>
        {can("skills:write") && <Button onClick={() => navigate("skills/new")}><Plus data-icon="inline-start" />{tr("新建技能")}</Button>}
      </ListToolbar>
      {!data ? <ListSkeleton /> : !rows.length && !tools.searching ? (
        <PageEmpty icon={<Lightbulb />} title={view === "mine" ? tr("还没有你自己的技能") : tr("还没有技能")} description={tr("新建技能，告诉 Stevin 某类事情该怎么做。")}>
          {can("skills:write") && <Button variant="secondary" onClick={() => navigate("skills/new")}><Plus data-icon="inline-start" />{tr("新建技能")}</Button>}
        </PageEmpty>
      ) : tools.rows.length ? (
        <ListTable>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>{tr("名称")}</TableHead>
              <TableHead className="w-24 max-sm:hidden">{tr("状态")}</TableHead>
              <TableHead className="w-12" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {paged.rows.map((s) => {
              const mobileMeta = s.enabled ? tr("已启用") : tr("已停用")
              const rowMeta = s.enabled ? <StatusBadge tone="ok">{tr("已启用")}</StatusBadge> : <StatusBadge tone="idle">{tr("已停用")}</StatusBadge>
              return (
                <OpenableTableRow key={`${s.resource_id}`} onOpen={() => open(s)}>
                  <TableCell className="max-w-0"><NameCell mobileMeta={mobileMeta} media={<LogoTile><Lightbulb /></LogoTile>} title={s.title || s.name} sub={s.title ? `${s.name} · ${s.blurb}` : s.blurb} /></TableCell>
                  <TableCell className="max-sm:hidden">{rowMeta}</TableCell>
                  <TableCell>
                    <RowMenu items={[
                      { label: tr("查看详情"), icon: Eye, onSelect: () => open(s) },
                      ...(mayWrite(s) && view !== "others" ? [{ label: s.enabled ? tr("停用") : tr("启用"), icon: s.enabled ? CirclePause : CirclePlay, onSelect: () => toggle.mutate(s) }] : []),
                    ]} />
                  </TableCell>
                </OpenableTableRow>
              )
            })}
            <FillerRows paged={paged} cols={4} />
          </TableBody>
        </ListTable>
      ) : <NoMatch onClear={tools.searching ? () => tools.setQ("") : undefined} />}
      <TablePager paged={paged} />
      {/* Under the list, not over it: the table starts at the same height on every tab. */}
      {data?.repo && view === "team" && <p className="text-xs text-muted-foreground">{tr("团队技能来自仓库")} <a className="font-medium text-foreground/80 underline-offset-4 hover:underline" href={`https://github.com/${data.repo}`} target="_blank" rel="noopener">{data.repo}<ExternalLink className="ml-0.5 inline size-3" /></a></p>}
    </div>
  )
}

function FoldCard({ title, note, children, defaultOpen = false }: { title: React.ReactNode; note?: string; children: React.ReactNode; defaultOpen?: boolean }) {
  return (
    <Collapsible asChild defaultOpen={defaultOpen}>
      <Card className="gap-0 overflow-hidden py-0">
        <CollapsibleTrigger className="group/fold flex h-11 w-full items-center gap-2 px-5 text-left text-sm font-medium hover:bg-muted/40 data-[state=open]:border-b">
          <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-data-[state=open]/fold:rotate-90" />
          {title}
          {note && <span className="ml-auto truncate text-xs font-normal text-muted-foreground">{note}</span>}
        </CollapsibleTrigger>
        <CollapsibleContent><CardContent className="px-5 py-4">{children}</CardContent></CollapsibleContent>
      </Card>
    </Collapsible>
  )
}

const when = (iso: string) => stamp(iso)?.toLocaleString(lang === "en" ? "en-US" : "zh-CN", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }) ?? iso

function LiveSkill({ publisher, name, startEditing }: { publisher: string; name: string; startEditing: boolean }) {
  const queries = useQueryClient()
  const owner = ownerParam()
  const id = { publisher, name }
  const detail = useQuery({ queryKey: ["skills", "one", publisher, name, owner, lang], queryFn: () => api<SkillDetail>(`${skillApi(id, owner)}${owner ? "&" : "?"}lang=${lang}`) })
  const refresh = () => queries.invalidateQueries({ queryKey: ["skills"] })
  const consent = useConsent()
  const [edit, setEdit] = React.useState<{ content: string; refs: { key: number; name: string; text: string }[] } | null>(null)
  const [removing, setRemoving] = React.useState(false)
  const s = detail.data
  const startEdit = React.useCallback((d: SkillDetail) => setEdit({ content: d.content ?? "", refs: d.ref_files.map((f, i) => ({ key: i, name: f.name, text: f.text })) }), [])
  const [autoEdited, setAutoEdited] = React.useState(false)
  if (startEditing && s && !autoEdited) { setAutoEdited(true); if (s.writable && s.content) startEdit(s) }
  const guard = useDraftGuard(!!edit && !!s && (edit.content !== (s.content ?? "") || JSON.stringify(edit.refs.map((r) => [r.name, r.text])) !== JSON.stringify(s.ref_files.map((f) => [f.name, f.text]))))
  const act = useMutation({
    mutationFn: ({ path, method = "POST", body }: { path: string; method?: "POST" | "PUT" | "DELETE"; body?: unknown; done?: string }) => api(path, { method, body }),
    onSuccess: (_, { done }) => { if (done) toast(done) },
    onError: (e) => toast.error(errorText(e)),
    onSettled: refresh,
  })

  if (detail.error && !s) return (
    <LoadError title={detail.error instanceof ApiError && detail.error.status === 404 ? tr("没有这个技能") : tr("技能加载失败")} error={detail.error} />
  )
  if (!s) return <DetailSkeleton />
  const personal = s.publisher === "person"
  const current = s.revisions.find((r) => r.active)
  // Another member's personal skill (?owner=): core reads, edits and publishes it for an
  // administrator, but its switch, rollback, unpin and delete only address the caller's own —
  // offering them here would act on the administrator's skill of the same name.
  const foreign = !!owner
  const save = () => {
    if (!edit) return
    const refs = Object.fromEntries(edit.refs.filter((r) => r.name.trim()).map((r) => [r.name.trim(), r.text]))
    consent.guard(
      (confirm) => api<SkillRow>(skillApi(s, owner), { method: "PUT", body: { content: edit.content, refs, confirm_code: confirm } }),
      () => { guard.commit(() => setEdit(null)); toast(tr("已保存"), { description: tr("已存为新版本并立即生效。") }); void refresh() },
    )
  }
  const publish = () => consent.guard(
    (confirm) => api<SkillRow>(`${skillApi(s)}/publish${owner ? `?owner=${encodeURIComponent(owner)}` : ""}`, { method: "POST", body: { confirm_code: confirm } }),
    (row) => { toast(tr("已发布为团队技能"), { description: row.name }); void refresh(); navigate(`skills/${skillPath(row)}`) },
  )

  return (
    <div className="flex flex-col gap-8">
      <DetailHead
        media={<Lightbulb className="size-5" />}
        title={s.title || s.name}
        meta={<>{s.title && <span className="font-mono text-xs">{s.name}</span>}{s.scopes.length > 0 && <span>{tr("{0} 项权限", [s.scopes.length])}</span>}{s.ref_files.length > 0 && <span>{tr("{0} 份补充资料", [s.ref_files.length])}</span>}{!s.enabled && <span>{tr("已停用")}</span>}</>}
        toggle={edit || !s.writable || foreign ? undefined : { checked: s.enabled, onCheckedChange: (on) => act.mutate({ path: `${skillApi(s)}/enabled`, method: "PUT", body: { enabled: on }, done: on ? tr("已启用 {0}", [s.name]) : tr("已停用 {0}", [s.name]) }), label: tr("启用或关闭 {0}", [s.name]) }}
        actions={edit ? <EditActions onCancel={() => guard.discard(() => setEdit(null))} onSave={save} /> : s.writable ? <>
          {s.content ? <HeadEdit onClick={() => startEdit(s)} /> : null}
          <HeadMore>
            {personal && s.can_team && <DropdownMenuItem onSelect={publish}><Share2 />{tr("发布为团队技能")}</DropdownMenuItem>}
            {s.pinned && s.can_team && !foreign && <DropdownMenuItem onSelect={() => act.mutate({ path: `${skillApi(s)}/unpin`, done: tr("已取消固定，跟随仓库最新版本") })}><RotateCw />{tr("跟随仓库最新版本")}</DropdownMenuItem>}
            {(personal || s.can_team) && !foreign && <><DropdownMenuSeparator /><DropdownMenuItem variant="destructive" onSelect={() => setRemoving(true)}><Trash2 />{tr("删除")}</DropdownMenuItem></>}
          </HeadMore>
        </> : undefined}
      />
      {!s.enabled && !edit && <Alert><AlertTitle>{tr("本工作区已停用")}</AlertTitle><AlertDescription>{tr("具有技能管理权限的成员启用后，Stevin 才会使用此技能。")}</AlertDescription></Alert>}
      {s.writable && !s.content && !edit && <p className="text-xs text-muted-foreground">{tr("这里还不能编辑：需要更新服务端。")}</p>}
      <DetailGrid aside={
        <SidePanel>
          <Prop label={tr("标识")}><span className="break-all">{s.publisher}/{s.name}</span></Prop>
          <Prop label={tr("权限")}>
            {s.scopes.length ? <div className="flex flex-wrap gap-1.5">{s.scopes.map((a) => <Badge key={a} variant="outline" className="bg-background font-mono font-normal"><ShieldCheck />{a}</Badge>)}</div>
              : <span className="text-muted-foreground">{tr("这个技能不读取任何飞书数据。")}</span>}
          </Prop>
          <Prop label={tr("范围|技能")}><span>{personal ? tr("个人技能") : tr("团队技能")}</span></Prop>
          {current && <Prop label={tr("当前版本")}><span>{current.revision.slice(0, 10)}</span><span className="text-xs text-muted-foreground tabular-nums">{when(current.created)}</span></Prop>}
          {s.required_by.length > 0 && <Prop label={tr("被这些依赖")}><span className="text-xs">{s.required_by.join("、")}</span></Prop>}
        </SidePanel>
      }>
        {edit ? <>
          <Block title="SKILL.md" hint={tr("保存后成为新版本并立即生效。")} action={<span className="pr-3 text-xs text-muted-foreground tabular-nums">{tr("{0} 行", [edit.content.split("\n").length])}</span>}>
            <CardContent className="flex flex-col gap-2 border-t px-5 py-4">
              <Textarea value={edit.content} onChange={(e) => setEdit({ ...edit, content: e.target.value })} aria-label="SKILL.md" spellCheck={false} className="h-[max(20rem,calc(100svh-26rem))] [field-sizing:fixed] bg-sidebar font-mono text-xs leading-relaxed md:text-xs dark:bg-sidebar" />
              <p className="text-xs text-muted-foreground">{tr("开头的 name 和 description 决定 Stevin 何时使用它。")}</p>
            </CardContent>
          </Block>
          <RefsEditor refs={edit.refs} onChange={(refs) => setEdit({ ...edit, refs })} />
        </> : <>
          {s.blurb && <Block title={tr("做什么")}><CardContent className="border-t px-5 py-4 text-sm leading-6">{s.blurb}</CardContent></Block>}
          <FoldCard title={tr("完整说明")} note={tr("Stevin 用这个技能时读到的全文")} defaultOpen>
            <Markdown text={s.body} />
          </FoldCard>
          {s.ref_files.length > 0 && <FoldCard title={tr("补充资料")} note={tr("{0} 份，按需读取", [s.ref_files.length])}>
            <div className="flex flex-col gap-3">
              {s.ref_files.map((f) => <Collapsible key={f.name}>
                <CollapsibleTrigger className="flex w-full items-center gap-2 font-mono text-xs hover:underline">{f.name}{f.name.endsWith(".py") && <Badge variant="secondary" className="font-sans font-normal">{tr("沙箱脚本")}</Badge>}</CollapsibleTrigger>
                <CollapsibleContent><ScrollBox className="mt-2 max-h-80 rounded-lg bg-sidebar"><pre className="p-3 pr-4 font-mono text-xs [overflow-wrap:anywhere] whitespace-pre-wrap">{f.text}</pre></ScrollBox></CollapsibleContent>
              </Collapsible>)}
            </div>
          </FoldCard>}
          {s.revisions.length > 1 && <FoldCard title={<span className="flex items-center gap-2"><History className="size-4" />{tr("版本")}</span>} note={tr("{0} 个", [s.revisions.length])}>
            <ul className="flex flex-col divide-y">
              {s.revisions.map((r) => <li key={r.revision} className="flex min-h-10 items-center gap-3 py-1.5 text-sm">
                <span className="font-mono text-xs">{r.revision.slice(0, 10)}</span>
                <span className="text-xs text-muted-foreground tabular-nums">{when(r.created)}</span>
                {r.active ? <Badge variant="secondary" className="ml-auto font-normal">{tr("当前")}</Badge>
                  : s.writable && !foreign && <Button size="sm" variant="ghost" className="ml-auto" disabled={act.isPending} onClick={() => act.mutate({ path: `${skillApi(s)}/revisions/${encodeURIComponent(r.revision)}/activate`, done: tr("已切回这个版本") })}>{tr("切回这个版本")}</Button>}
              </li>)}
            </ul>
          </FoldCard>}
        </>}
      </DetailGrid>
      <AlertDialog open={removing} onOpenChange={setRemoving}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tr("删除 {0}？", [s.name])}</AlertDialogTitle>
            <AlertDialogDescription>{s.required_by.length ? tr("有自动化或插件依赖它：{0}。", [s.required_by.join("、")]) : tr("Stevin 之后不会再用它。")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tr("取消")}</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => act.mutate({ path: skillApi(s), method: "DELETE", done: tr("已删除 {0}", [s.name]) }, { onSuccess: () => navigate("skills") })}>{tr("删除")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {consent.dialog}
    </div>
  )
}

type Ref = { key: number; name: string; text: string }
// Reference files: a name (a path inside the skill) and its text; uploads are read as text.
// .py files become helpers in the sandbox.
function RefsEditor({ refs, onChange }: { refs: Ref[]; onChange: (refs: Ref[]) => void }) {
  const upload = React.useRef<HTMLInputElement>(null)
  const next = () => Math.max(0, ...refs.map((r) => r.key)) + 1
  return (
    <Block title={tr("补充资料")} hint={tr("技能里让 Stevin 打开的文件；.py 文件会成为沙箱里的辅助脚本。")}>
      <CardContent className="flex flex-col gap-3 border-t px-5 py-4">
        {refs.length > 0 && <ItemGroup className="gap-2">
          {refs.map((f) => <Item key={f.key} variant="outline" size="sm" className="flex-col items-stretch gap-2 py-2">
            <div className="flex items-center gap-2">
              <ItemContent className="min-w-0"><Input value={f.name} onChange={(e) => onChange(refs.map((x) => x.key === f.key ? { ...x, name: e.target.value } : x))} placeholder="references/notes.md" aria-label={tr("文件名")} autoFocus={!f.name} className="h-8 font-mono text-xs md:text-xs" /></ItemContent>
              <ItemActions>
                {f.name.endsWith(".py") && <Badge variant="secondary" className="font-normal">{tr("沙箱脚本")}</Badge>}
                <Button variant="ghost" size="icon-sm" aria-label={tr("移除 {0}", [f.name || tr("这个文件")])} onClick={() => onChange(refs.filter((x) => x.key !== f.key))} className="text-muted-foreground hover:text-destructive"><X /></Button>
              </ItemActions>
            </div>
            <Textarea value={f.text} onChange={(e) => onChange(refs.map((x) => x.key === f.key ? { ...x, text: e.target.value } : x))} aria-label={tr("{0} 的内容", [f.name || tr("这个文件")])} spellCheck={false} className="min-h-24 font-mono text-xs md:text-xs" />
          </Item>)}
        </ItemGroup>}
        <div className={cn("flex flex-wrap items-center gap-2", !refs.length && "flex-col justify-center rounded-lg border border-dashed py-6")}>
          {!refs.length && <p className="text-muted-foreground">{tr("尚未添加补充资料。")}</p>}
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Button variant="outline" size="sm" onClick={() => onChange([...refs, { key: next(), name: "", text: "" }])}><FilePlus data-icon="inline-start" />{tr("添加文件")}</Button>
            <Button variant="outline" size="sm" onClick={() => upload.current?.click()}><Upload data-icon="inline-start" />{tr("上传文件…")}</Button>
          </div>
          <input ref={upload} type="file" multiple hidden onChange={async (e) => {
            const files = [...(e.target.files ?? [])]
            e.target.value = ""
            const read = await Promise.all(files.map(async (file, i) => ({ key: next() + i, name: `references/${file.name}`, text: await file.text() })))
            onChange([...refs, ...read])
          }} />
        </div>
      </CardContent>
    </Block>
  )
}

const NAME = /^[a-z0-9-]{1,64}$/
const TEMPLATE_BODY = tr("# 我的技能\n\n## 何时使用\n用户提到……的时候。\n\n## 步骤\n1. \n2. \n")

// 新建技能: the name and 做什么 become the SKILL.md frontmatter, then the instructions; personal
// unless an administrator makes it a team skill.
function LiveNewSkill() {
  const { me } = useSession()
  const admin = me.scopes["skills:write"] === "all"
  const [name, setName] = React.useState("")
  const [what, setWhat] = React.useState("")
  const [body, setBody] = React.useState(TEMPLATE_BODY)
  const [team, setTeam] = React.useState(false)
  const [refs, setRefs] = React.useState<Ref[]>([])
  const [tried, setTried] = React.useState(false)
  const guard = useDraftGuard(!!name || !!what || body !== TEMPLATE_BODY || team || refs.length > 0)
  const consent = useConsent()
  const n = name.trim()
  const reason = !n ? tr("请输入技能名称") : !NAME.test(n) ? tr("名称只能用小写字母、数字和 -。") : !what.trim() ? tr("请描述需要完成的工作") : undefined
  const create = () => {
    if (reason) return
    // JSON's quoted string is a valid YAML double-quoted scalar: a ":" or "#" stays text.
    const content = `---\nname: ${n}\ndescription: ${JSON.stringify(what.trim().replace(/\s*\n+\s*/g, " "))}\n---\n${body}`
    const files = Object.fromEntries(refs.filter((r) => r.name.trim()).map((r) => [r.name.trim(), r.text]))
    consent.guard(
      (confirm) => api<SkillRow>("/api/skills", { method: "POST", body: { content, refs: files, team, confirm_code: confirm } }),
      (row) => guard.commit(() => { toast(tr("技能已创建"), { description: row.name }); navigate(`skills/${skillPath(row)}`) }),
    )
  }
  return (
    <div className="flex flex-col gap-8">
      <DetailHead
        media={<Lightbulb />}
        title={n}
        editTitle={{ value: name, onChange: setName, label: tr("名称"), placeholder: "my-skill", invalid: (tried || !!n) && !NAME.test(n) }}
        meta={<span>{tr("小写字母、数字和 -")}</span>}
      />
      <TopBar slot="actions"><EditActions saveLabel={tr("创建")} onCancel={() => guard.discard(() => navigate("skills"))} onSave={create} onBlocked={() => setTried(true)} reason={reason} /></TopBar>
      <DetailGrid aside={admin ? (
        <SidePanel>
          <h3 className="text-xs text-muted-foreground">{tr("详情")}</h3>
          <FieldGroup className={SETTING_ROWS}>
            <SettingRow inline label={tr("团队技能")} htmlFor="k-team" description={tr("启用后，工作区所有成员均可使用；未启用时仅你可使用。")}>
              <Switch id="k-team" checked={team} onCheckedChange={setTeam} />
            </SettingRow>
          </FieldGroup>
        </SidePanel>
      ) : undefined}>
        <Block title={tr("做什么")} hint={tr("描述技能的适用场景，Stevin 会据此判断何时使用。")}>
          <CardContent className="border-t px-5 py-4"><Textarea value={what} onChange={(e) => setWhat(e.target.value)} aria-label={tr("做什么")} aria-invalid={tried && !what.trim() || undefined} placeholder={tr("例如：用户要整理会议录音或逐字稿时，提取决定和待办。")} className="min-h-20 bg-sidebar dark:bg-sidebar" /></CardContent>
        </Block>
        <Block title={tr("完整说明")} hint={tr("Stevin 用这个技能时读到的全文，Markdown。")}>
          <CardContent className="border-t px-5 py-4"><Textarea value={body} onChange={(e) => setBody(e.target.value)} aria-label={tr("完整说明")} spellCheck={false} className="min-h-64 bg-sidebar font-mono text-xs leading-relaxed md:text-xs dark:bg-sidebar" /></CardContent>
        </Block>
        <RefsEditor refs={refs} onChange={setRefs} />
      </DetailGrid>
      {consent.dialog}
    </div>
  )
}
