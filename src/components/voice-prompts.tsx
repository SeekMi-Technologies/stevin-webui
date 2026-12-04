// The workspace's Live voice prompt, per audience: 对内 (members, on the web) and 对外
// (visitors, on the phone) are two resources in core (prompt:org:voice-*) with six editable
// fields each; the platform-locked sections show read-only, and 预览 shows the instructions a
// call actually gets. Writes carry the revision the form was loaded from — a save after
// someone else's answers 409, and the form reloads the newer text.
import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Check, Copy, FileText, LockKeyhole, Maximize2, Monitor, Phone, Plus, X } from "lucide-react"
import { toast } from "@/lib/toast"

import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ScrollBox } from "@/components/scroll-box"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { EditContext } from "@/components/settings-dialog"
import { tr } from "@/i18n"
import { api, ApiError, errorText } from "@/lib/api"
import { useSession } from "@/session"

import { SettingRow, SETTING_BADGE, SETTING_BUTTON, SETTING_ICON_BUTTON, SETTING_ROWS, SETTING_TOKENS } from "@/components/settings"
import { FieldGroup } from "@/components/ui/field"
import { cn } from "@/lib/utils"

const PROMPT_BADGE = cn(SETTING_BADGE, "bg-info-soft/55")

type Audience = "internal" | "external"

const AUDIENCES = [
  { value: "internal", label: "内部通话", description: "团队成员 · 网页通话", icon: Monitor },
  { value: "external", label: "外部来电", description: "外部用户 · 电话来电", icon: Phone },
] as const

const audienceLabel = (audience: Audience) => tr(AUDIENCES.find(({ value }) => value === audience)!.label)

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
type SavedPrompt = Omit<PromptView, "defaults" | "locked">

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

const DEMO_VIEWS: Record<Audience, PromptView> = {
  internal: {
    persona: null,
    backchannel: null,
    interruption: null,
    handoff_rules: [],
    backend_rules: "",
    handoff_editable: false,
    revision: "demo-internal-1",
    defaults: {
      persona: "语气自然直接，回答简洁明了，每次只追问一个关键问题。",
      backchannel: "倾听时给出简短自然的回应，不打断对方发言。",
      interruption: "对方插话时立刻暂停，听完后再顺着对方的问题继续。",
      handoff_rules: "需要读写外部系统、修改配置或执行长任务时转交给后台处理。",
    },
    locked: {
      system_preamble: "遵循工作区安全与权限策略。",
      handoff_rules: "所有高风险写操作必须经过审批。",
      no_handoff_rules: "纯问答或查状态直接口头回复。",
    },
  },
  external: {
    persona: null,
    backchannel: null,
    interruption: null,
    handoff_rules: [],
    backend_rules: "",
    handoff_editable: false,
    revision: "demo-external-1",
    defaults: {
      persona: "礼貌代表团队接听来电，清晰记录来意并确认后续安排。",
      backchannel: "倾听时给出简短自然的回应，不打断对方发言。",
      interruption: "对方插话时立刻暂停，听完后再顺着对方的问题继续。",
      handoff_rules: "收集来电人姓名、联系方式和诉求后转交团队跟进。",
    },
    locked: {
      system_preamble: "不向外部来电者泄露内部数据或凭据。",
      handoff_rules: "外部来电不可直接执行内部写操作。",
      no_handoff_rules: "常规咨询可直接解答。",
    },
  },
}

export function VoicePrompts({ phoneEnabled = false }: { phoneEnabled?: boolean }) {
  const { live, can } = useSession()
  const session = React.useContext(EditContext)
  const [audience, setAudienceState] = React.useState<Audience>("internal")
  const groupName = React.useId()
  const setAudience = (a: Audience) => (session ?? { request: (f: () => void) => f() }).request(() => setAudienceState(a))
  if (live && !can("models:write")) return null
  const externalLocked = audience === "external" && !phoneEnabled
  // The page's head, as a settings Block draws it, with the scenario cards under it.
  const head: Head = (action) => <>
    <div className="flex items-start justify-between gap-4">
      <div className="flex flex-col gap-1">
        <h3 className="text-base font-semibold tracking-[-0.01em]">{tr("语音提示词")}</h3>
        <p className="text-xs leading-5 text-muted-foreground">{tr("对整个工作区生效，保存后应用于新通话。")}</p>
      </div>
      {action}
    </div>
    <fieldset className="mb-1 min-w-0">
      <legend className="mb-2 text-xs font-medium text-muted-foreground">{tr("通话场景")}</legend>
      <div className="grid gap-2.5 sm:grid-cols-2">
        {AUDIENCES.map(({ value, label, description, icon: Icon }) => {
          const selected = audience === value
          return <label key={value} className="relative min-w-0 cursor-pointer">
            <input type="radio" name={groupName} value={value} checked={selected} onChange={() => setAudience(value)} className="peer sr-only" />
            <span className={cn(
              "flex h-full items-center gap-3 rounded-xl border px-3.5 py-2.5 transition-colors peer-focus-visible:ring-1 peer-focus-visible:ring-info-border",
              selected ? "border-info-border/30 bg-info-soft/55 hover:bg-info-soft/65" : "border-border bg-transparent hover:bg-foreground/[0.04]",
            )}>
              <Icon aria-hidden="true" className={`size-4 shrink-0 ${selected ? "text-info" : "text-muted-foreground"}`} />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5"><span className="flex items-center gap-1.5 text-sm font-medium">{tr(label)}{value === "external" && !phoneEnabled && <LockKeyhole aria-hidden="true" className="size-3.5 text-muted-foreground" />}</span><span className="text-[13px] leading-5 text-muted-foreground">{tr(description)}</span></span>
              <Check aria-hidden="true" className={`size-4 shrink-0 text-info ${selected ? "" : "invisible"}`} />
            </span>
          </label>
        })}
      </div>
    </fieldset>
    {externalLocked && (
      <div className="flex items-start gap-2.5 rounded-xl border border-warning/30 bg-warning-soft/50 px-3.5 py-2.5 text-[13px]">
        <LockKeyhole aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-warning" />
        <div className="flex flex-col gap-0.5">
          <p className="font-medium text-foreground">{tr("需要配置工作区号码")}</p>
          <p className="leading-5 text-muted-foreground">{tr("配置工作区电话号码后才能编辑外部来电提示词，目前仅可查看默认配置。")}</p>
        </div>
      </div>
    )}
  </>
  return <section className="flex flex-col gap-2.5"><PromptEditor key={audience} audience={audience} head={head} readOnly={externalLocked} live={live} /></section>
}

type Head = (action: React.ReactNode) => React.ReactNode

function PromptEditor({ audience, head, readOnly, live }: { audience: Audience; head: Head; readOnly: boolean; live: boolean }) {
  const view = useQuery({ queryKey: ["voice-prompt", audience], queryFn: () => api<PromptView>(`/api/voice/prompts/${audience}`), enabled: live })
  if (!live) {
    return <PromptForm key={audience} audience={audience} head={head} view={DEMO_VIEWS[audience]} reload={() => {}} readOnly={readOnly} live={false} />
  }
  if (view.error && !view.data) {
    return <>{head(null)}<div className="flex items-center gap-3 py-4 text-sm"><span className="text-destructive">{errorText(view.error)}</span><Button variant="secondary" className={SETTING_BUTTON} onClick={() => void view.refetch()}>{tr("重试")}</Button></div></>
  }
  if (!view.data) return <>{head(null)}<div className="flex justify-center py-8" aria-busy="true"><Spinner /></div></>
  // A new revision remounts the form (fresh draft) — also what a 409 refetch produces.
  return <PromptForm key={view.data.revision} audience={audience} head={head} view={view.data} reload={() => void view.refetch()} readOnly={readOnly} live />
}

// A dialog drawn as Activity's task card and 新建任务 are: a 56 px head with the title (its hint
// beside it) and ✕, a body that scrolls under ScrollBox's floating bar, and the actions in a row
// under it, no rules between them. On a phone it fills the screen. It opens over the settings dialog
// (min(85vh, 720px) tall) and stays inside it.
function PromptDialogContent({ title, description, children, actions, fillBody = false, pending = false }: { title: string; description?: string; children: React.ReactNode; actions?: React.ReactNode; fillBody?: boolean; pending?: boolean }) {
  return <DialogContent showCloseButton={false}
    // The field being edited takes the focus on open, else the text itself (not ✕, which would show its ring).
    onOpenAutoFocus={(e) => { e.preventDefault(); const box = e.currentTarget as HTMLElement; (box.querySelector<HTMLElement>("textarea, input") ?? box.querySelector<HTMLElement>("[data-prompt-body]") ?? box).focus() }}
    className={cn("flex max-h-[min(80vh,40rem)] w-[calc(100%-2rem)] max-w-2xl! flex-col gap-0 overflow-hidden p-0 max-sm:h-svh max-sm:max-h-svh max-sm:w-full max-sm:max-w-full! max-sm:rounded-none", SETTING_TOKENS)}>
    <div className="flex h-12 shrink-0 items-center gap-3 pr-3 pl-6">
      <DialogTitle className="shrink-0 text-base font-semibold">{title}</DialogTitle>
      <DialogDescription className="min-w-0 truncate text-xs text-muted-foreground max-sm:sr-only">{description}</DialogDescription>
      <DialogClose asChild><Button variant="ghost" size="icon" className={cn(SETTING_ICON_BUTTON, "ml-auto shrink-0")} disabled={pending} aria-label={tr("关闭")}><X /></Button></DialogClose>
    </div>
    {fillBody ? <div className="flex min-h-0 flex-1 flex-col px-6 pt-1 text-sm leading-6 max-sm:px-4">{children}</div>
      // Text that scrolls sits in a frame, so it ends at the frame's edge and not at the buttons.
      : <ScrollBox className="mx-6 min-h-0 flex-1 rounded-xl border border-border has-[[data-prompt-body]:focus-visible]:border-info-border max-sm:mx-4">
        {/* Focusable, so the keyboard scrolls text that has nothing else to focus. */}
        <div tabIndex={0} aria-label={title} data-prompt-body className="p-4 text-sm leading-6 outline-none">{children}</div>
      </ScrollBox>}
    <div className="flex shrink-0 items-center justify-end gap-2 px-6 pt-3 pb-4 max-sm:flex-wrap max-sm:px-4 max-sm:[&>button]:flex-1">
      {actions ?? <DialogClose asChild><Button variant="secondary">{tr("关闭")}</Button></DialogClose>}
    </div>
  </DialogContent>
}

// Two lines of a field's text on a light ground; `onOverflow` says whether there is more than that.
function Excerpt({ children, onOverflow }: { children: React.ReactNode; onOverflow: (more: boolean) => void }) {
  const excerpt = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => {
    const node = excerpt.current
    if (!node) return
    const measure = () => onOverflow(node.scrollHeight > node.clientHeight + 1)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [children, onOverflow])
  return <div className="rounded-xl bg-secondary px-3.5 py-2.5">
    <div ref={excerpt} className="line-clamp-2 whitespace-pre-wrap text-sm leading-5 text-foreground [overflow-wrap:anywhere]">{children}</div>
  </div>
}

function PromptSettingRow(props: Omit<React.ComponentProps<typeof SettingRow>, "inline">) {
  return <div className="[&>[data-slot=field]]:flex-wrap [&_[data-slot=field-content]]:basis-36 [&>[data-slot=field]>:last-child]:ml-auto">
    <SettingRow {...props} inline />
  </div>
}

function EditablePromptSetting<Value>({ label, hint, value, onSave, pending, custom, excerpt, renderEditor, renderNote, renderActions, fillBody, readOnly = false }: {
  // `excerpt` is the field's text as it reads now; nothing when the field is empty.
  label: string; hint?: string; value: Value; onSave: (value: Value) => Promise<unknown>; pending: boolean; custom: boolean; excerpt?: React.ReactNode; fillBody?: boolean; readOnly?: boolean
  renderNote?: (value: Value) => React.ReactNode
  renderEditor: (value: Value, setValue: (value: Value) => void) => React.ReactNode
  renderActions?: (value: Value, setValue: (value: Value) => void) => React.ReactNode
}) {
  const [editing, setEditing] = React.useState(false)
  const [more, setMore] = React.useState(false)
  const [buffer, setBuffer] = React.useState(value)
  const editLabel = tr("编辑{0}", [label])
  const fullLabel = tr("查看全文")
  return <Dialog open={editing} onOpenChange={(open) => { if (pending) return; if (open) setBuffer(value); setEditing(open) }}>
    <div className="flex flex-col gap-2 py-2.5!">
      <PromptSettingRow label={label} description={hint}>
        {custom && <Badge variant="info" className={PROMPT_BADGE}>{tr("自定义")}</Badge>}
        <div className="flex items-center gap-1">
          {/* The whole text, read-only, when the two lines under the row cut it short. */}
          {excerpt && more && <Dialog>
            <Tooltip><TooltipTrigger asChild><DialogTrigger asChild><Button variant="ghost" size="icon-sm" aria-label={fullLabel} className={SETTING_ICON_BUTTON}><Maximize2 /></Button></DialogTrigger></TooltipTrigger><TooltipContent>{fullLabel}</TooltipContent></Tooltip>
            <PromptDialogContent title={label} description={tr("只读预览，关闭后返回原位置。")}><div className="whitespace-pre-wrap [overflow-wrap:anywhere]">{excerpt}</div></PromptDialogContent>
          </Dialog>}
          <DialogTrigger asChild><Button type="button" variant="secondary" className={SETTING_BUTTON} disabled={readOnly}>{tr("更改")}</Button></DialogTrigger>
        </div>
      </PromptSettingRow>
      {excerpt ? <Excerpt onOverflow={setMore}>{excerpt}</Excerpt> : <p className="rounded-xl bg-secondary px-3.5 py-2.5 text-sm leading-5 text-muted-foreground">{tr("尚未添加规则")}</p>}
    </div>
    <PromptDialogContent title={editLabel} description={hint} fillBody={fillBody} pending={pending} actions={<>
      {renderNote?.(buffer)}
      {renderActions?.(buffer, setBuffer)}
      <Button variant="secondary" disabled={pending} onClick={() => setEditing(false)}>{tr("取消")}</Button>
      <Button disabled={pending || JSON.stringify(buffer) === JSON.stringify(value)} onClick={() => void onSave(buffer).then(() => setEditing(false), () => undefined)}>{pending && <Spinner aria-hidden="true" />}{tr("保存")}</Button>
    </>}>{renderEditor(buffer, setBuffer)}</PromptDialogContent>
  </Dialog>
}

function PromptTextSetting({ value, defaultValue, onSave, pending, label = tr("人设"), hint, hasDefault = true, readOnly = false }: { value: string; defaultValue: string; onSave: (value: string) => Promise<unknown>; pending: boolean; label?: string; hint?: string; hasDefault?: boolean; readOnly?: boolean }) {
  const isDefault = !value.trim()
  const effective = isDefault ? defaultValue : value
  return <EditablePromptSetting label={label} hint={hint} value={effective} pending={pending} readOnly={readOnly} fillBody
    onSave={(text) => onSave(text === defaultValue ? "" : text)}
    custom={!isDefault}
    excerpt={effective || undefined}
    renderEditor={(text, setText) => <Textarea autoFocus aria-label={label} value={text} maxLength={8000} disabled={pending} onChange={(event) => setText(event.target.value)} spellCheck={false} rows={8} className="min-h-40 flex-1 resize-none overscroll-contain rounded-xl border-transparent bg-secondary px-3.5 py-2.5 text-sm leading-6 text-foreground focus-visible:border-info-border focus-visible:bg-background focus-visible:ring-0" />}
    renderNote={(text) => <span className="mr-auto text-xs tabular-nums text-muted-foreground max-sm:w-full">{text.length.toLocaleString()} / 8,000</span>}
    renderActions={(text, setText) => hasDefault && <Button variant="ghost" disabled={pending || text === defaultValue} onClick={() => setText(defaultValue)}>{tr("使用平台默认")}</Button>}
  />
}


type Handoff = Pick<Draft, "handoff_rules" | "handoff_editable">

function HandoffSetting({ value, defaults, owner, pending, onSave, readOnly = false }: { value: Handoff; defaults: string; owner: boolean; pending: boolean; onSave: (value: Handoff) => Promise<unknown>; readOnly?: boolean }) {
  const label = tr("转交规则")
  const customRules = value.handoff_rules.filter((rule) => rule.trim())
  const usesDefault = !value.handoff_editable || !customRules.length
  return <EditablePromptSetting label={label} value={value} pending={pending} readOnly={readOnly} onSave={onSave} custom={customRules.length > 0}
    hint={usesDefault ? tr("下面的规则追加在默认规则之后。") : tr("下面的列表完全替代默认规则。")}
    excerpt={<>
      {usesDefault && defaults}
      {customRules.map((rule, index) => <div key={index}>- {rule}</div>)}
    </>}
    renderEditor={(draft, setDraft) => <fieldset disabled={pending} className="flex min-w-0 flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs text-muted-foreground">
          {draft.handoff_editable ? tr("自定义模式：默认规则不生效") : tr("追加模式：默认规则仍然生效")}
          {!owner && <span> · {tr("只有工作区所有者可以切换")}</span>}
        </span>
        <Switch checked={draft.handoff_editable} disabled={!owner} onCheckedChange={(checked) => setDraft({ ...draft, handoff_editable: checked })} aria-label={tr("自定义转交规则")} />
      </div>
      {!draft.handoff_editable && <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">{defaults}</p>}
      {draft.handoff_rules.map((rule, index) => (
        <div key={index} className="flex items-center gap-2">
          <Input aria-label={label + ` ${index + 1}`} maxLength={1000} value={rule} onChange={(event) => setDraft({ ...draft, handoff_rules: draft.handoff_rules.map((item, position) => position === index ? event.target.value : item) })} placeholder={tr("什么时候把这件事交给后端")} />
          <Button variant="ghost" size="icon-sm" aria-label={tr("删除这条规则")} onClick={() => setDraft({ ...draft, handoff_rules: draft.handoff_rules.filter((_, position) => position !== index) })}><X /></Button>
        </div>
      ))}
      <div><Button variant="secondary" disabled={draft.handoff_rules.length >= 100} onClick={() => setDraft({ ...draft, handoff_rules: [...draft.handoff_rules, ""] })}><Plus data-icon="inline-start" />{tr("添加规则")}</Button></div>
    </fieldset>}
  />
}

function PromptForm({ audience, head, view, reload, readOnly, live }: { audience: Audience; head: Head; view: PromptView; reload: () => void; readOnly: boolean; live: boolean }) {
  const queries = useQueryClient()
  const { me } = useSession()
  const owner = me.user.role === "owner"
  const draft = draftOf(view)

  const fail = (e: unknown) => {
    if (e instanceof ApiError && e.status === 409) {
      toast.error(tr("提示词已被其他成员更新，已自动加载最新版本。"))
      reload()
    } else toast.error(errorText(e))
  }
  const saved = (next: SavedPrompt) => {
    queries.setQueryData<PromptView>(["voice-prompt", audience], { ...view, ...next })
    void queries.invalidateQueries({ queryKey: ["voice-prompt", audience, "preview"] })
  }
  const save = useMutation({
    mutationFn: (patch: Partial<Draft>) => api<SavedPrompt>(`/api/voice/prompts/${audience}`, { method: "PUT", body: { ...toSpec({ ...draft, ...patch }), expected_revision: view.revision } }),
    onSuccess: (next) => { toast.success(tr("已保存，对新通话生效")); saved(next) },
    onError: fail,
  })
  const reset = useMutation({
    mutationFn: () => api<SavedPrompt>(`/api/voice/prompts/${audience}/reset`, { method: "POST", body: { expected_revision: view.revision } }),
    onSuccess: (next) => { toast.success(tr("已恢复默认")); saved(next) },
    onError: fail,
  })

  return (
    <>
      {head(<Preview audience={audience} onReset={() => { if (!live) { toast.success(tr("已恢复默认")); return } reset.mutate() }} resetDisabled={readOnly || save.isPending || reset.isPending} live={live} />)}
      <fieldset disabled={save.isPending || reset.isPending} className="min-w-0 border-0 p-0">
      <FieldGroup className={SETTING_ROWS}>
      <PromptTextSetting hint={tr("设置 Stevin 的角色、语气和表达方式。")} value={draft.persona} defaultValue={view.defaults.persona} pending={save.isPending} readOnly={readOnly} onSave={(persona) => live ? save.mutateAsync({ persona }) : Promise.resolve(toast.success(tr("已保存，对新通话生效")))} />
      <PromptTextSetting label={tr("插话反馈")} hint={tr("倾听时使用的简短回应。")} value={draft.backchannel} defaultValue={view.defaults.backchannel} pending={save.isPending} readOnly={readOnly} onSave={(backchannel) => live ? save.mutateAsync({ backchannel }) : Promise.resolve(toast.success(tr("已保存，对新通话生效")))} />
      <PromptTextSetting label={tr("打断处理")} hint={tr("用户插话时如何停止和继续回应。")} value={draft.interruption} defaultValue={view.defaults.interruption} pending={save.isPending} readOnly={readOnly} onSave={(interruption) => live ? save.mutateAsync({ interruption }) : Promise.resolve(toast.success(tr("已保存，对新通话生效")))} />
      <HandoffSetting value={{ handoff_rules: draft.handoff_rules, handoff_editable: draft.handoff_editable }} defaults={view.defaults.handoff_rules} owner={owner} pending={save.isPending} readOnly={readOnly} onSave={(v) => live ? save.mutateAsync(v) : Promise.resolve(toast.success(tr("已保存，对新通话生效")))} />
      <PromptTextSetting label={tr("后端规则")} hint={tr("交给后台处理任务时遵循的工作区规则。")} value={draft.backend_rules} defaultValue="" hasDefault={false} pending={save.isPending} readOnly={readOnly} onSave={(backend_rules) => live ? save.mutateAsync({ backend_rules }) : Promise.resolve(toast.success(tr("已保存，对新通话生效")))} />
      <div><Dialog>
        <PromptSettingRow label={tr("平台规则")} description={tr("通话中始终遵循的基础规则，由平台维护。") }>
          <DialogTrigger asChild><Button variant="secondary" className={SETTING_BUTTON}><LockKeyhole />{tr("查看规则")}</Button></DialogTrigger>
        </PromptSettingRow>
        <PromptDialogContent title={tr("平台规则")} description={`${audienceLabel(audience)} · ${tr("只读")}`}>
          <div className="divide-y divide-border">
            {LOCKED_LABELS.filter(([key]) => view.locked[key]).map(([key, label]) => <section key={key} className="space-y-2 py-4 first:pt-0 last:pb-0"><h4 className="font-medium">{label}</h4><p className="whitespace-pre-wrap text-muted-foreground [overflow-wrap:anywhere]">{view.locked[key]}</p></section>)}
          </div>
        </PromptDialogContent>
      </Dialog></div>
      </FieldGroup>
      </fieldset>
    </>
  )
}

// The composed instructions as core would send them, from the saved revision — unsaved edits
// in the form are not part of it.
function Preview({ audience, onReset, resetDisabled, live }: { audience: Audience; onReset: () => void; resetDisabled: boolean; live: boolean }) {
  const [copied, setCopied] = React.useState(false)
  const copy = async (text: string) => { try { await navigator.clipboard.writeText(text); setCopied(true) } catch { toast.error(tr("复制失败，请重试")) } }
  const [open, setOpen] = React.useState(false)
  const q = useQuery({
    queryKey: ["voice-prompt", audience, "preview"],
    queryFn: () => api<{ revision: string; instructions: string }>(`/api/voice/prompts/${audience}/preview`),
    enabled: open && live,
  })
  return (
    <Dialog open={open} onOpenChange={(next) => { setOpen(next); setCopied(false) }}>
      <DialogTrigger asChild><Button variant="secondary" className={cn(SETTING_BUTTON, "shrink-0")}><FileText />{tr("预览完整提示词")}</Button></DialogTrigger>
      <PromptDialogContent title={tr("预览完整提示词")} description={`${audienceLabel(audience)} · ${tr("已保存版本")}`}
        actions={<>
          <AlertDialog>
            <AlertDialogTrigger asChild><Button variant="ghost" disabled={resetDisabled}>{tr("恢复默认")}</Button></AlertDialogTrigger>
            <AlertDialogContent className={SETTING_TOKENS}>
              <AlertDialogHeader>
                <AlertDialogTitle>{tr("将「{0}」的全部语音提示词恢复为平台默认？", [audienceLabel(audience)])}</AlertDialogTitle>
                <AlertDialogDescription>{tr("恢复后对新通话生效。「{0}」不受影响。", [audienceLabel(audience === "internal" ? "external" : "internal")])}</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{tr("取消")}</AlertDialogCancel>
                <AlertDialogAction onClick={onReset}>{tr("恢复默认")}</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
          <Button variant="secondary" disabled={live ? (!q.data || !!q.error) : false} onClick={() => void copy(live ? (q.data?.instructions ?? "") : DEMO_VIEWS[audience].defaults.persona)}>{copied ? <Check data-icon="inline-start" /> : <Copy data-icon="inline-start" />}{copied ? tr("已复制") : tr("复制")}</Button>
        </>}>
        <div aria-busy={q.isPending}>
          {!live ? <div className="whitespace-pre-wrap [overflow-wrap:anywhere]">{`${DEMO_VIEWS[audience].defaults.persona}\n\n${DEMO_VIEWS[audience].defaults.backchannel}\n\n${DEMO_VIEWS[audience].defaults.interruption}`}</div> : q.isPending ? <div className="flex justify-center p-4"><Spinner /></div>
            : q.error ? <div className="flex items-center justify-between gap-3"><p className="text-xs text-destructive">{errorText(q.error)}</p><Button variant="secondary" className={SETTING_BUTTON} onClick={() => void q.refetch()}>{tr("重试")}</Button></div>
            : <div className="whitespace-pre-wrap [overflow-wrap:anywhere]">{q.data?.instructions}</div>}
        </div>
      </PromptDialogContent>
    </Dialog>
  )
}
