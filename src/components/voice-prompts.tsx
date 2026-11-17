// The workspace's Live voice prompt, per audience: 对内 (members, on the web) and 对外
// (visitors, on the phone) are two resources in core (prompt:org:voice-*) with six editable
// fields each; the platform-locked sections show read-only, and 预览 shows the instructions a
// call actually gets. Writes carry the revision the form was loaded from — a save after
// someone else's answers 409, and the form reloads the newer text.
import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { ChevronRight, Plus, X } from "lucide-react"
import { toast } from "sonner"

import { ScrollBox } from "@/components/scroll-box"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { Block, EditContext } from "@/components/settings-dialog"
import { tr } from "@/i18n"
import { api, ApiError, errorText } from "@/lib/api"
import { useSession } from "@/session"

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
  return (
    <Block title={tr("语音提示词")} description={tr("对内(网页通话)和对外(电话)两套,保存后对新通话生效。")}
      action={
        <Tabs value={audience} onValueChange={(v) => setAudience(v as Audience)}>
          <TabsList>
            <TabsTrigger value="internal">{tr("对内")}</TabsTrigger>
            <TabsTrigger value="external">{tr("对外")}</TabsTrigger>
          </TabsList>
        </Tabs>
      }>
      <PromptEditor key={audience} audience={audience} />
    </Block>
  )
}

function PromptEditor({ audience }: { audience: Audience }) {
  const view = useQuery({ queryKey: ["voice-prompt", audience], queryFn: () => api<PromptView>(`/api/voice/prompts/${audience}`) })
  if (view.error && !view.data) {
    return <div className="flex items-center gap-3 py-4 text-sm"><span className="text-destructive">{errorText(view.error)}</span><Button variant="outline" size="sm" onClick={() => void view.refetch()}>{tr("重试")}</Button></div>
  }
  if (!view.data) return <div className="flex justify-center py-8" aria-busy="true"><Spinner /></div>
  // A new revision remounts the form (fresh draft) — also what a 409 refetch produces.
  return <PromptForm key={view.data.revision} audience={audience} view={view.data} reload={() => void view.refetch()} />
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col gap-1">
        <span className="text-sm font-medium">{label}</span>
        {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
      </div>
      {children}
    </div>
  )
}

function Fold({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Collapsible>
      <CollapsibleTrigger className="group/fold flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
        <ChevronRight className="size-3.5 transition-transform group-data-[state=open]/fold:rotate-90" />{label}
      </CollapsibleTrigger>
      <CollapsibleContent>
        <ScrollBox className="mt-1.5 max-h-48 rounded-md bg-sidebar dark:bg-sidebar">
          <pre className="whitespace-pre-wrap p-3 text-xs leading-relaxed [overflow-wrap:anywhere]">{children}</pre>
        </ScrollBox>
      </CollapsibleContent>
    </Collapsible>
  )
}

function PromptForm({ audience, view, reload }: { audience: Audience; view: PromptView; reload: () => void }) {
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
    <>
      <Field label={tr("人设")} hint={tr("Stevin 在通话里是谁、怎么说话。留空使用默认。")}>
        <Textarea value={draft.persona} onChange={(e) => set("persona", e.target.value)} placeholder={tr("留空使用默认")} spellCheck={false} className="min-h-28 bg-sidebar font-mono text-xs leading-relaxed md:text-xs dark:bg-sidebar" />
        <Fold label={tr("默认人设")}>{view.defaults.persona}</Fold>
      </Field>
      <Field label={tr("插话反馈")} hint={tr("听对方说话时的简短回应(「嗯」「好的」)。留空使用默认。")}>
        <Textarea value={draft.backchannel} onChange={(e) => set("backchannel", e.target.value)} placeholder={tr("留空使用默认")} spellCheck={false} className="min-h-20 bg-sidebar font-mono text-xs leading-relaxed md:text-xs dark:bg-sidebar" />
        <Fold label={tr("默认插话反馈")}>{view.defaults.backchannel}</Fold>
      </Field>
      <Field label={tr("打断处理")} hint={tr("被打断时怎么停、怎么接上。留空使用默认。")}>
        <Textarea value={draft.interruption} onChange={(e) => set("interruption", e.target.value)} placeholder={tr("留空使用默认")} spellCheck={false} className="min-h-20 bg-sidebar font-mono text-xs leading-relaxed md:text-xs dark:bg-sidebar" />
        <Fold label={tr("默认打断处理")}>{view.defaults.interruption}</Fold>
      </Field>
      <Field label={tr("转交规则")} hint={draft.handoff_editable ? tr("下面的列表完全替代默认规则。") : tr("下面的规则追加在默认规则之后。")}>
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-muted-foreground">
            {draft.handoff_editable ? tr("自定义模式:默认规则不生效") : tr("追加模式:默认规则仍然生效")}
            {!owner && <span> · {tr("只有工作区所有者可以切换")}</span>}
          </span>
          <Switch checked={draft.handoff_editable} disabled={!owner} onCheckedChange={(v) => set("handoff_editable", v)} aria-label={tr("自定义转交规则")} />
        </div>
        {!draft.handoff_editable && <Fold label={tr("默认转交规则")}>{view.defaults.handoff_rules}</Fold>}
        {draft.handoff_rules.map((rule, i) => (
          <div key={i} className="flex items-center gap-2">
            <Input value={rule} onChange={(e) => ruleAt(i, e.target.value)} placeholder={tr("什么时候把这件事交给后端")} className="text-xs" />
            <Button variant="ghost" size="icon-sm" aria-label={tr("删除这条规则")} onClick={() => set("handoff_rules", draft.handoff_rules.filter((_, j) => j !== i))}><X /></Button>
          </div>
        ))}
        <div>
          <Button variant="outline" size="sm" onClick={() => set("handoff_rules", [...draft.handoff_rules, ""])}><Plus data-icon="inline-start" />{tr("添加规则")}</Button>
        </div>
      </Field>
      <Field label={tr("后端规则")} hint={tr("只发给后端 Stevin 的组织规则,不进语音提示词、不会被念出来。")}>
        <Textarea value={draft.backend_rules} onChange={(e) => set("backend_rules", e.target.value)} placeholder={tr("例如:退款一律先确认订单号")} spellCheck={false} className="min-h-20 bg-sidebar font-mono text-xs leading-relaxed md:text-xs dark:bg-sidebar" />
      </Field>
      <Field label={tr("固定内容")} hint={tr("平台锁定,不可编辑。组装完整提示词时按固定顺序拼入。")}>
        <div className="flex flex-col gap-2">
          {LOCKED_LABELS.filter(([key]) => view.locked[key]).map(([key, label]) => (
            <Fold key={key} label={label}>{view.locked[key]}</Fold>
          ))}
        </div>
      </Field>
      <Preview audience={audience} dirty={dirty} />
      <div className="flex items-center gap-2 pt-1">
        <Button onClick={() => save.mutate()} disabled={!dirty || save.isPending || reset.isPending}>{save.isPending && <Spinner aria-hidden="true" />}{tr("保存")}</Button>
        <Button variant="outline" onClick={() => setResetting(true)} disabled={save.isPending || reset.isPending}>{tr("恢复默认")}</Button>
        <span className="ml-auto font-mono text-xs text-muted-foreground">{view.revision.slice(0, 10)}</span>
      </div>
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
    </>
  )
}

// The composed instructions as core would send them, from the saved revision — unsaved edits
// in the form are not part of it.
function Preview({ audience, dirty }: { audience: Audience; dirty: boolean }) {
  const [open, setOpen] = React.useState(false)
  const q = useQuery({
    queryKey: ["voice-prompt", audience, "preview"],
    queryFn: () => api<{ revision: string; instructions: string }>(`/api/voice/prompts/${audience}/preview`),
    enabled: open,
  })
  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <CollapsibleTrigger className="group/fold flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground">
        <ChevronRight className="size-3.5 transition-transform group-data-[state=open]/fold:rotate-90" />
        {tr("预览完整提示词")}
        {dirty && <span className="font-normal">{tr("(当前已保存的版本)")}</span>}
      </CollapsibleTrigger>
      <CollapsibleContent>
        <ScrollBox className="mt-1.5 max-h-80 rounded-md bg-sidebar dark:bg-sidebar" aria-busy={!q.data}>
          {q.isPending ? <div className="flex justify-center p-4"><Spinner /></div>
            : q.error ? <p className="p-3 text-xs text-destructive">{errorText(q.error)}</p>
            : <pre className="whitespace-pre-wrap p-3 font-mono text-xs leading-relaxed [overflow-wrap:anywhere]">{q.data?.instructions}</pre>}
        </ScrollBox>
      </CollapsibleContent>
    </Collapsible>
  )
}
