// The workspace's Live voice prompt, per audience: 对内 (members, on the web) and 对外
// (visitors, on the phone) are two resources in core (prompt:org:voice-*) with six editable
// fields each; the platform-locked sections show read-only, and 预览 shows the instructions a
// call actually gets. Writes carry the revision the form was loaded from — a save after
// someone else's answers 409, and the form reloads the newer text.
import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Check, Copy, LockKeyhole, Pencil, ChevronRight, Plus, X } from "lucide-react"
import { toast } from "sonner"

import { ScrollBox } from "@/components/scroll-box"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { Block, EditContext } from "@/components/settings-dialog"
import { tr } from "@/i18n"
import { api, ApiError, errorText } from "@/lib/api"
import { useSession } from "@/session"

import { MenuSelect } from "@/components/menu-select"
import { SettingRow, SETTING_CONTROL, SETTING_ROWS } from "@/components/settings"
import { FieldGroup } from "@/components/ui/field"

type Audience = "internal" | "external"

type PromptView = {
  persona: string | null
  backchannel: string | null
  interruption: string | null
  handoff_rules: string[]
  backend_rules: string
  handoff_editable: boolean
  revision: string
  // defaults.handoff_rules is one newline-separated text block, not a list.
  defaults: { persona: string; backchannel: string; interruption: string; handoff_rules: string }
  locked: Record<string, string>
}

// The form holds strings; an empty text field means "use the default" (null on the wire).
type Draft = {
  persona: string; backchannel: string; interruption: string
  handoff_rules: string[]; backend_rules: string; handoff_editable: boolean
}

const draftOf = (v: PromptView): Draft => ({
  persona: v.persona ?? "", backchannel: v.backchannel ?? "", interruption: v.interruption ?? "",
  handoff_rules: [...v.handoff_rules], backend_rules: v.backend_rules, handoff_editable: v.handoff_editable,
})

const toSpec = (d: Draft) => ({
  persona: d.persona.trim() ? d.persona : null,
  backchannel: d.backchannel.trim() ? d.backchannel : null,
  interruption: d.interruption.trim() ? d.interruption : null,
  handoff_rules: d.handoff_rules.map((r) => r.trim()).filter(Boolean),
  backend_rules: d.backend_rules,
  handoff_editable: d.handoff_editable,
})

const LOCKED_LABELS: [string, string][] = [
  ["identity", tr("身份")],
  ["delivery", tr("转达方式")],
  ["generic_backend_tools", tr("后端工具")],
  ["delegation_guard", tr("转交守卫")],
  ["result_reporting", tr("结果汇报")],
  ["appended_instructions", tr("附加指令")],
  ["no_handoff_rules", tr("不转交的情形")],
]

export function VoicePrompts() {
  const { live, can } = useSession()
  const session = React.useContext(EditContext)
  const [audience, setAudienceState] = React.useState<Audience>("internal")
  const setAudience = (a: Audience) => (session ?? { request: (f: () => void) => f() }).request(() => setAudienceState(a))
  if (!live || !can("models:write")) return null
  const selector = <SettingRow label={tr("通话场景")} description={audience === "internal" ? tr("团队成员通过网页与 Stevin 通话") : tr("外部用户通过电话联系 Stevin")}>
    <MenuSelect value={audience} onValueChange={(v) => setAudience(v as Audience)} label={tr("通话场景")} className={SETTING_CONTROL} options={[{value: "internal", label: tr("内部通话")}, {value: "external", label: tr("外部来电")}]} />
  </SettingRow>
  return <PromptEditor key={audience} audience={audience} selector={selector} />
}

function PromptEditor({ audience, selector }: { audience: Audience; selector: React.ReactNode }) {
  const view = useQuery({ queryKey: ["voice-prompt", audience], queryFn: () => api<PromptView>(`/api/voice/prompts/${audience}`) })
  if (view.error && !view.data) {
    return <div className="flex items-center gap-3 py-4 text-sm"><span className="text-destructive">{errorText(view.error)}</span><Button variant="outline" size="sm" onClick={() => void view.refetch()}>{tr("重试")}</Button></div>
  }
  if (!view.data) return <div className="flex justify-center py-8" aria-busy="true"><Spinner /></div>
  // A new revision remounts the form (fresh draft) — also what a 409 refetch produces.
  return <PromptForm key={view.data.revision} audience={audience} selector={selector} view={view.data} reload={() => void view.refetch()} />
}

function ReadOnlyContent({ children, expandable = false, count, label }: { children: React.ReactNode; expandable?: boolean; count?: number; label: string }) {
  const [open, setOpen] = React.useState(false)
  return <div className="overflow-hidden rounded-md border border-border/60 bg-sidebar">
    <div className="px-3 py-2.5"><div className={`whitespace-pre-wrap [overflow-wrap:anywhere] text-sm leading-6 text-foreground/80 ${expandable ? "line-clamp-4" : ""}`}>{children}</div></div>
    {expandable && <div className="flex items-center justify-between gap-3 border-t border-border/50 px-3 py-1.5">
      <span className="text-xs tabular-nums text-muted-foreground">{count === undefined ? tr("长文本") : tr("{0} 条自定义规则", [String(count)])}</span>
      <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => setOpen(true)}>{tr("查看全文")}<ChevronRight className="size-3.5" /></Button>
    </div>}
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="flex max-h-[80dvh] flex-col overflow-hidden sm:max-w-2xl">
        <DialogHeader><DialogTitle>{label}</DialogTitle><DialogDescription>{tr("只读预览，关闭后返回原位置。")}</DialogDescription></DialogHeader>
        <div tabIndex={0} className="min-h-0 overflow-y-auto whitespace-pre-wrap [overflow-wrap:anywhere] pr-2 text-sm leading-6">{children}</div>
      </DialogContent>
    </Dialog>
  </div>
}

function Field({ label, hint, children, preview, previewCount }: { label: string; hint?: string; children: React.ReactNode; preview?: React.ReactNode; previewCount?: number }) {
  const [editing, setEditing] = React.useState(false)
  return <div>
    <SettingRow label={label} description={hint}>
      <Button variant="ghost" size="icon-sm" aria-label={label === tr("固定内容") ? tr("固定内容") : tr("编辑{0}", [label])} onClick={() => setEditing((v) => !v)} aria-expanded={editing} className="text-muted-foreground hover:text-foreground">{label === tr("固定内容") ? <ChevronRight className={editing ? "rotate-90" : ""} /> : <Pencil />}</Button>
    </SettingRow>
    {editing ? <div className="mt-4 flex flex-col gap-3">{children}</div> : preview && <div className="mt-3"><ReadOnlyContent label={label} expandable={(previewCount ?? 0) > 4} count={previewCount}>{preview}</ReadOnlyContent></div>}

  </div>
}

function PromptTextSetting({ value, defaultValue, onChange, label = tr("人设"), hint, hasDefault = true }: { value: string; defaultValue: string; onChange: (value: string) => void; label?: string; hint?: string; hasDefault?: boolean }) {
  const [editing, setEditing] = React.useState(false)
  const [buffer, setBuffer] = React.useState("")
  const original = React.useRef(value)
  const isDefault = !value.trim()
  const effective = isDefault ? defaultValue : value
  const start = () => { original.current = value; setBuffer(effective); setEditing(true) }
  return <div className="flex flex-col gap-3">
    <SettingRow label={label} description={hint}>
      {hasDefault && <Badge variant="secondary" className="font-normal">{isDefault ? tr("平台默认") : tr("自定义")}</Badge>}
      {!editing && <Tooltip><TooltipTrigger asChild><Button variant="ghost" size="icon-sm" aria-label={tr("编辑{0}", [label])} aria-expanded={false} onClick={start} className="text-muted-foreground hover:text-foreground"><Pencil /></Button></TooltipTrigger><TooltipContent>{tr("编辑{0}", [label])}</TooltipContent></Tooltip>}
    </SettingRow>
    {editing ? <>
      <Textarea autoFocus aria-label={label} value={buffer} maxLength={8000} onChange={(e) => { setBuffer(e.target.value); onChange(e.target.value === defaultValue ? "" : e.target.value) }} spellCheck={false} className="min-h-32 resize-y rounded-md border bg-sidebar px-3 py-2.5 text-sm leading-6 dark:bg-sidebar" />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs tabular-nums text-muted-foreground">{buffer.length.toLocaleString()} / 8,000</span>
        <div className="flex items-center gap-2">
          {hasDefault && <Button variant="ghost" size="sm" onClick={() => { setBuffer(defaultValue); onChange("") }}>{tr("使用平台默认")}</Button>}
          <Button variant="ghost" size="sm" onClick={() => { onChange(original.current); setEditing(false) }}>{tr("取消")}</Button>
          <Button variant="outline" size="sm" onClick={() => setEditing(false)}>{tr("完成编辑")}</Button>
        </div>
      </div>
    </> : effective ? <ReadOnlyContent label={label} expandable={effective.length > 320 || effective.split("\n").length > 4}>{effective}</ReadOnlyContent> : <p className="text-sm text-muted-foreground">{tr("尚未添加规则")}</p>}

  </div>
}


function PromptForm({ audience, selector, view, reload }: { audience: Audience; selector: React.ReactNode; view: PromptView; reload: () => void }) {
  const queries = useQueryClient()
  const session = React.useContext(EditContext)
  const { me } = useSession()
  const owner = me.user.role === "owner"
  const [draft, setDraft] = React.useState<Draft>(() => draftOf(view))
  const [resetting, setResetting] = React.useState(false)
  const dirty = JSON.stringify(toSpec(draft)) !== JSON.stringify(toSpec(draftOf(view)))
  const setDirty = session?.setDirty
  React.useEffect(() => {
    setDirty?.(dirty)
    return () => setDirty?.(false)
  }, [dirty, setDirty])

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }))

  const fail = (e: unknown) => {
    if (e instanceof ApiError && e.status === 409) {
      toast.error(tr("提示词刚被其他人修改,已加载最新版本。"))
      reload()
    } else toast.error(errorText(e))
  }
  const saved = () => {
    setDirty?.(false)
    void queries.invalidateQueries({ queryKey: ["voice-prompt"] })
  }
  const save = useMutation({
    mutationFn: () => api<PromptView>(`/api/voice/prompts/${audience}`, { method: "PUT", body: { ...toSpec(draft), expected_revision: view.revision } }),
    onSuccess: () => { toast(tr("已保存,对新通话生效")); saved() },
    onError: fail,
  })
  const reset = useMutation({
    mutationFn: () => api<PromptView>(`/api/voice/prompts/${audience}/reset`, { method: "POST", body: { expected_revision: view.revision } }),
    onSuccess: () => { toast(tr("已恢复默认")); saved() },
    onError: fail,
  })

  const ruleAt = (i: number, value: string) => set("handoff_rules", draft.handoff_rules.map((r, j) => (j === i ? value : r)))

  return (
    <div className="flex flex-col gap-6">
      <Block title={tr("语音提示词")} description={tr("保存后对新通话生效。") + (dirty ? " · " + tr("有未保存的修改") : "")}
        action={<div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => setResetting(true)} disabled={save.isPending || reset.isPending}>{tr("恢复默认")}</Button>
          <Button size="sm" onClick={() => save.mutate()} disabled={!dirty || save.isPending || reset.isPending}>{save.isPending && <Spinner aria-hidden="true" />}{tr("保存")}</Button>
        </div>}>
        {selector}
      </Block>
      <Preview audience={audience} dirty={dirty} />
      <fieldset disabled={save.isPending || reset.isPending} className="min-w-0 border-0 p-0">
      <FieldGroup className={SETTING_ROWS}>
      <PromptTextSetting hint={tr("设置 Stevin 的角色、语气和表达方式。")} value={draft.persona} defaultValue={view.defaults.persona} onChange={(v) => set("persona", v)} />
      <PromptTextSetting label={tr("插话反馈")} hint={tr("倾听时使用的简短回应。")} value={draft.backchannel} defaultValue={view.defaults.backchannel} onChange={(v) => set("backchannel", v)} />
      <PromptTextSetting label={tr("打断处理")} hint={tr("用户插话时如何停止和继续回应。")} value={draft.interruption} defaultValue={view.defaults.interruption} onChange={(v) => set("interruption", v)} />
      <Field label={tr("转交规则")} previewCount={draft.handoff_rules.filter((r) => r.trim()).length} preview={<>{(!draft.handoff_editable || !draft.handoff_rules.some((r) => r.trim())) && view.defaults.handoff_rules}{draft.handoff_rules.filter((r) => r.trim()).map((r, i) => <div key={i}>- {r}</div>)}</>} hint={draft.handoff_editable && draft.handoff_rules.some((r) => r.trim()) ? tr("下面的列表完全替代默认规则。") : tr("下面的规则追加在默认规则之后。")}>
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-muted-foreground">
            {draft.handoff_editable ? tr("自定义模式:默认规则不生效") : tr("追加模式:默认规则仍然生效")}
            {!owner && <span> · {tr("只有工作区所有者可以切换")}</span>}
          </span>
          <Switch checked={draft.handoff_editable} disabled={!owner} onCheckedChange={(v) => set("handoff_editable", v)} aria-label={tr("自定义转交规则")} />
        </div>
        {!draft.handoff_editable && <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">{view.defaults.handoff_rules}</p>}
        {draft.handoff_rules.map((rule, i) => (
          <div key={i} className="flex items-center gap-2">
            <Input aria-label={tr("转交规则") + ` ${i + 1}`} maxLength={1000} value={rule} onChange={(e) => ruleAt(i, e.target.value)} placeholder={tr("什么时候把这件事交给后端")} className="text-xs" />
            <Button variant="ghost" size="icon-sm" aria-label={tr("删除这条规则")} onClick={() => set("handoff_rules", draft.handoff_rules.filter((_, j) => j !== i))}><X /></Button>
          </div>
        ))}
        <div>
          <Button variant="outline" size="sm" disabled={draft.handoff_rules.length >= 100} onClick={() => set("handoff_rules", [...draft.handoff_rules, ""])}><Plus data-icon="inline-start" />{tr("添加规则")}</Button>
        </div>
      </Field>
      <PromptTextSetting label={tr("后端规则")} hint={tr("交给后台处理任务时遵循的工作区规则。")} value={draft.backend_rules} defaultValue="" hasDefault={false} onChange={(v) => set("backend_rules", v)} />
      <Collapsible>
        <CollapsibleTrigger className="group/fold flex w-full items-center justify-between gap-3 rounded-sm text-left outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <span className="flex flex-col gap-1"><span className="text-sm font-medium">{tr("平台规则")}</span><span className="text-xs leading-relaxed text-muted-foreground">{tr("通话中始终遵循的基础规则，由平台维护。")}</span></span>
          <span className="flex shrink-0 items-center gap-3 text-muted-foreground"><span className="flex items-center gap-1 text-xs"><LockKeyhole className="size-3" />{tr("只读")}</span><ChevronRight className="size-4 transition-transform group-data-[state=open]/fold:rotate-90" /></span>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div className="mt-5 space-y-5 border-l pl-4">
            {LOCKED_LABELS.filter(([key]) => view.locked[key]).map(([key, label]) => <section key={key} className="space-y-2"><h4 className="text-xs font-medium">{label}</h4><p className="whitespace-pre-wrap break-words text-sm leading-6 text-muted-foreground">{view.locked[key]}</p></section>)}
          </div>
        </CollapsibleContent>
      </Collapsible>
      </FieldGroup>
      </fieldset>
      <AlertDialog open={resetting} onOpenChange={setResetting}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tr("恢复默认?")}</AlertDialogTitle>
            <AlertDialogDescription>{tr("这一套提示词将恢复为平台默认,立即对新通话生效。")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tr("取消")}</AlertDialogCancel>
            <AlertDialogAction onClick={() => { setResetting(false); reset.mutate() }}>{tr("恢复默认")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

// The composed instructions as core would send them, from the saved revision — unsaved edits
// in the form are not part of it.
function Preview({ audience, dirty }: { audience: Audience; dirty: boolean }) {
  const [copied, setCopied] = React.useState(false)
  const copy = async (text: string) => { try { await navigator.clipboard.writeText(text); setCopied(true) } catch { toast.error(tr("复制失败，请重试")) } }
  const [open, setOpen] = React.useState(false)
  const q = useQuery({
    queryKey: ["voice-prompt", audience, "preview"],
    queryFn: () => api<{ revision: string; instructions: string }>(`/api/voice/prompts/${audience}/preview`),
    enabled: open,
  })
  return (
    <Collapsible open={open} onOpenChange={(next) => { setOpen(next); setCopied(false) }}>
      <CollapsibleTrigger className="group/fold flex w-full items-center justify-between gap-3 border-b pb-4 text-left">
        <span className="flex flex-col gap-1"><span className="text-sm font-medium">{tr("预览完整提示词")}</span><span className="text-xs text-muted-foreground">{dirty ? tr("显示已保存版本，未保存的修改不会包含在内。") : tr("查看当前场景已保存的完整提示词。")}</span></span>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-data-[state=open]/fold:rotate-90" />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="mt-3 flex items-center justify-between gap-3">
          <Badge variant="secondary" className="font-normal">{tr("已保存版本")}</Badge>
          <Button variant="ghost" size="sm" disabled={!q.data || !!q.error} onClick={() => void copy(q.data?.instructions ?? "")}>{copied ? <Check /> : <Copy />}{copied ? tr("已复制") : tr("复制")}</Button>
        </div>
        <ScrollBox className="mt-1.5 max-h-80 rounded-md bg-sidebar dark:bg-sidebar" aria-busy={q.isPending}>
          {q.isPending ? <div className="flex justify-center p-4"><Spinner /></div>
            : q.error ? <div className="flex items-center justify-between gap-3 p-3"><p className="text-xs text-destructive">{errorText(q.error)}</p><Button variant="outline" size="sm" onClick={() => void q.refetch()}>{tr("重试")}</Button></div>
            : <pre className="whitespace-pre-wrap p-3 font-mono text-xs leading-relaxed [overflow-wrap:anywhere]">{q.data?.instructions}</pre>}
        </ScrollBox>
      </CollapsibleContent>
    </Collapsible>
  )
}
