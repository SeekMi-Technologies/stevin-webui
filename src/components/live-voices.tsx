// Your own Live voices (GET/POST /api/live/voices): describe a voice in words, core has it
// generated, and the one you pick is the voice your next call speaks in. Only your own voices
// are listed; a call under way keeps the voice it started with.
import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { ArrowLeft, Check, Plus, Trash2 } from "lucide-react"

import { Panel } from "@/components/detail"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { MenuSelect } from "@/components/menu-select"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import { tr } from "@/i18n"
import { api, ApiError, errorText } from "@/lib/api"
import { toast } from "@/lib/toast"
import { cn } from "@/lib/utils"

type Voice = { id: string; name: string; prompt: string; selected: boolean; created_at: string }
type Voices = { voices: Voice[]; limit: number }

const KEY = ["live", "voices"]
const NAME_MAX = 80
const PROMPT_MAX = 2000
// Core answers with a code; these are the ones a person can act on.
const CODES: Record<string, string> = {
  voice_limit_reached: tr("音色数量已达上限，先删除一个再创建。"),
  voice_refused: tr("这段描述没能生成音色，换一种说法再试。"),
  voice_name_invalid: tr("请填写音色名称。"),
  voice_prompt_invalid: tr("请填写音色描述。"),
  voice_not_found: tr("这个音色已经不存在了。"),
  voice_provider_unavailable: tr("语音服务暂时不可用，请稍后再试。"),
  live_not_configured: tr("这个工作区的语音服务还没配置好。请联系管理员。"),
}
// Qualities to pick instead of finding the words. The vendor takes one description, so each
// pick becomes English wording in front of what the member typed.
const ANY = "-"
const TRAITS: { label: string; options: [label: string, wording: string][] }[] = [
  { label: tr("声线"), options: [[tr("男声"), "masculine presentation"], [tr("女声"), "feminine presentation"], [tr("中性"), "androgynous presentation"]] },
  { label: tr("年龄感"), options: [[tr("二十多岁"), "an adult in their 20s"], [tr("三十多岁"), "an adult in their 30s"], [tr("四五十岁"), "a middle-aged adult"], [tr("年长"), "an older adult in their 60s or 70s"]] },
  { label: tr("音高"), options: [[tr("低沉"), "low pitch"], [tr("适中"), "mid-range pitch"], [tr("偏高"), "high pitch"]] },
  { label: tr("质感"), options: [[tr("温暖"), "a warm, smooth tone"], [tr("明亮"), "a bright, clear tone"], [tr("沙哑"), "a husky, slightly raspy tone"], [tr("轻柔"), "a soft, breathy tone"]] },
  { label: tr("语速"), options: [[tr("偏慢"), "a slow, unhurried pace"], [tr("适中"), "a steady, conversational pace"], [tr("偏快"), "a brisk, energetic pace"]] },
  { label: tr("口音"), options: [[tr("普通话"), "a standard Mandarin Chinese accent"], [tr("美式英语"), "an American English accent"], [tr("英式英语"), "a British English accent"]] },
]
const NO_TRAITS = TRAITS.map(() => ANY)
const QUALITIES = "Voice qualities: "
const WORDING_LABEL = new Map(TRAITS.flatMap((trait) => trait.options.map(([label, wording]) => [wording, label] as const)))
// A saved description starts with the English wording of the picks; the list shows their labels instead.
function shown(prompt: string) {
  if (!prompt.startsWith(QUALITIES)) return prompt
  const end = prompt.indexOf(".", QUALITIES.length)
  if (end < 0) return prompt
  const picks = prompt.slice(QUALITIES.length, end).split("; ")
  if (!picks.every((w) => WORDING_LABEL.has(w))) return prompt
  return [...picks.map((w) => WORDING_LABEL.get(w)), prompt.slice(end + 1).trim()].filter(Boolean).join(" · ")
}
const reason = (e: unknown) => (e instanceof ApiError && typeof e.detail === "string" && CODES[e.detail]) || errorText(e)

export function LiveVoicesDialog({ open, onOpenChange, inCall = false }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  inCall?: boolean
}) {
  const queries = useQueryClient()
  const list = useQuery({ queryKey: KEY, queryFn: () => api<Voices>("/api/live/voices"), enabled: open })
  const [view, setView] = React.useState<"list" | "create">("list")
  const [name, setName] = React.useState("")
  const [prompt, setPrompt] = React.useState("")
  const [traits, setTraits] = React.useState(NO_TRAITS)
  const picked = traits.flatMap((v, i) => (v === ANY ? [] : [TRAITS[i].options[Number(v)][1]]))
  const qualities = picked.length ? `${QUALITIES}${picked.join("; ")}. ` : ""
  const described = (qualities + prompt.trim()).trim()
  // Picking a quality after typing can push the whole description past the cap.
  const over = Math.max(0, described.length - PROMPT_MAX)
  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(null)
  const [expanded, setExpanded] = React.useState<Record<string, boolean>>({})
  // Shown in the dialog, not as a toast: a toast is one clipped line and these say what to do next.
  const [error, setError] = React.useState("")

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setConfirmDeleteId(null)
      setError("")
      if (!create.isPending) setView("list")
    }
    onOpenChange(next)
  }

  const saved = (next: Voices) => { setError(""); queries.setQueryData(KEY, next) }
  const failed = (e: unknown) => setError(reason(e))
  const create = useMutation({
    mutationFn: () => api<Voices>("/api/live/voices", { method: "POST", body: { name: name.trim(), prompt: described } }),
    onSuccess: (next) => { saved(next); setName(""); setPrompt(""); setTraits(NO_TRAITS); setView("list"); toast.success(tr("音色已创建")) },
    onError: failed,
  })
  const select = useMutation({
    mutationFn: (id: string | null) => api<Voices>("/api/live/voices/selected", { method: "PUT", body: { id } }),
    onSuccess: (next) => { saved(next); setConfirmDeleteId(null); toast.success(tr("已更换，下次通话生效")) },
    onError: (e) => { failed(e); void queries.invalidateQueries({ queryKey: KEY }) },
  })
  const remove = useMutation({
    mutationFn: (id: string) => api<Voices>(`/api/live/voices/${encodeURIComponent(id)}`, { method: "DELETE" }),
    onSuccess: (next) => { saved(next); setConfirmDeleteId(null); toast.success(tr("音色已删除")) },
    onError: (e) => { failed(e); setConfirmDeleteId(null); void queries.invalidateQueries({ queryKey: KEY }) },
  })
  const busy = create.isPending || select.isPending || remove.isPending
  const voices = list.data?.voices ?? []
  const limit = list.data?.limit ?? 0
  const full = voices.length >= limit
  const chosen = voices.find((v) => v.selected)?.id ?? null

  const renderRow = (id: string | null, title: string, description: string) => {
    const on = chosen === id
    const confirming = id !== null && confirmDeleteId === id
    const isExpanded = id !== null && !!expanded[id]
    const expandable = id !== null && description.length > 56
    return (
      <div
        key={id ?? "default"}
        className={cn(
          "flex items-start gap-3 border-t border-border/70 px-4 py-3 transition-colors first:border-t-0",
          on ? "bg-muted/35" : "hover:bg-muted/40",
        )}
      >
        <button
          type="button"
          disabled={busy || confirming}
          aria-pressed={on}
          onClick={() => { if (!on) select.mutate(id) }}
          className={cn(
            "flex min-w-0 flex-1 items-start gap-3 text-left outline-none focus-visible:ring-1 focus-visible:ring-ring rounded-sm",
            !on && !busy && !confirming && "cursor-pointer",
          )}
        >
          <span
            aria-hidden="true"
            className={cn(
              "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border transition-colors",
              on ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/35 bg-background",
            )}
          >
            {on && <Check className="size-2.5 stroke-[3]" />}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="truncate text-sm leading-5 font-medium text-foreground" title={title}>{title}</span>
              {on && <Badge variant="secondary" className="h-5 shrink-0 rounded-full px-2 text-[11px] font-medium">{tr("当前使用")}</Badge>}
            </div>
            <p className={cn("mt-0.5 text-[13px] leading-5 text-muted-foreground [overflow-wrap:anywhere]", expandable && !isExpanded && "line-clamp-2")}>
              {description}
            </p>
          </div>
        </button>
        <div className="flex shrink-0 items-center gap-1">
          {confirming ? (
            <>
              <Button size="sm" variant="destructive" disabled={busy} onClick={() => remove.mutate(id)}>
                {remove.isPending && <Spinner />}{tr("确认删除")}
              </Button>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => setConfirmDeleteId(null)}>
                {tr("取消")}
              </Button>
            </>
          ) : (
            <>
              {expandable && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-xs text-muted-foreground"
                  onClick={() => setExpanded((cur) => ({ ...cur, [id]: !cur[id] }))}
                >
                  {isExpanded ? tr("收起") : tr("展开")}
                </Button>
              )}
              {id && (
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  disabled={busy}
                  className="text-muted-foreground hover:text-destructive"
                  aria-label={tr("删除音色 {0}", [title])}
                  onClick={() => setConfirmDeleteId(id)}
                >
                  <Trash2 className="size-4" />
                </Button>
              )}
            </>
          )}
        </div>
      </div>
    )
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[85svh] grid-cols-[minmax(0,1fr)] overflow-y-auto sm:max-w-lg">
        {view === "list" ? (
          <>
            <DialogHeader>
              <DialogTitle>{tr("我的音色")}</DialogTitle>
              <DialogDescription>
                {inCall
                  ? tr("当前通话保持原音色，更换后将在下次通话生效。")
                  : tr("点击即可切换音色，只用于你自己的通话，下次通话生效。")}
              </DialogDescription>
            </DialogHeader>
            {list.isPending ? <div className="flex justify-center py-8"><Spinner /></div>
              : list.isError ? <p className="text-sm text-destructive">{errorText(list.error)}</p>
              : <>
                <Panel className="px-0">
                  {renderRow(null, tr("默认音色"), tr("工作区的标准声音。"))}
                  {voices.map((v) => renderRow(v.id, v.name, shown(v.prompt)))}
                </Panel>
                {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
                {limit > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {full
                        ? tr("已达上限（{0}/{1}），删除后可继续创建", [voices.length, limit])
                        : tr("自定义音色 {0} / {1}", [voices.length, limit])}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      disabled={full || busy}
                      onClick={() => { setError(""); setConfirmDeleteId(null); setView("create") }}
                    >
                      <Plus data-icon="inline-start" />{tr("新建音色")}
                    </Button>
                  </div>
                )}
              </>}
          </>
        ) : (
          <>
            <DialogHeader>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="-ml-1.5 shrink-0"
                  disabled={create.isPending}
                  aria-label={tr("返回")}
                  onClick={() => { setError(""); setView("list") }}
                >
                  <ArrowLeft className="size-4" />
                </Button>
                <DialogTitle>{tr("新建音色")}</DialogTitle>
              </div>
              <DialogDescription>{tr("用文字描述你想要的声音，生成需要几秒到一分钟。")}</DialogDescription>
            </DialogHeader>
            <form
              className="flex flex-col gap-4"
              onSubmit={(event) => {
                event.preventDefault()
                if (!busy && !full && name.trim() && described && !over) create.mutate()
              }}
            >
              <FieldGroup className="gap-4">
                <Field>
                  <FieldLabel htmlFor="live-voice-name">{tr("音色名称")}</FieldLabel>
                  <Input
                    id="live-voice-name"
                    value={name}
                    maxLength={NAME_MAX}
                    disabled={create.isPending || full}
                    onChange={(event) => setName(event.target.value)}
                    placeholder={tr("例如：沉稳男声")}
                  />
                </Field>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {TRAITS.map((trait, i) => (
                    <Field key={trait.label} className="min-w-0 gap-1.5">
                      <FieldLabel htmlFor={`live-voice-trait-${i}`}>{trait.label}</FieldLabel>
                      <MenuSelect
                        id={`live-voice-trait-${i}`}
                        label={trait.label}
                        size="sm"
                        className="w-full"
                        disabled={create.isPending || full}
                        value={traits[i]}
                        onValueChange={(v) => setTraits((was) => was.map((x, j) => (j === i ? v : x)))}
                        options={[{ value: ANY, label: tr("不限") }, ...trait.options.map(([label], n) => ({ value: String(n), label }))]}
                      />
                    </Field>
                  ))}
                </div>
                <Field>
                  <FieldLabel htmlFor="live-voice-prompt">{picked.length ? tr("补充描述（可选）") : tr("音色描述")}</FieldLabel>
                  <Textarea
                    id="live-voice-prompt"
                    value={prompt}
                    maxLength={PROMPT_MAX - qualities.length}
                    aria-invalid={over > 0}
                    rows={3}
                    disabled={create.isPending || full}
                    onChange={(event) => setPrompt(event.target.value)}
                    placeholder={tr("例如：三十多岁的男声，低沉温和，语速偏慢，带一点笑意，像深夜电台主持人。")}
                  />
                  <FieldDescription>{over ? tr("描述太长，请删掉 {0} 个字符。", [over]) : tr("上面选几项，或直接写：情绪、性格、像谁的说话方式，越具体越接近。")}</FieldDescription>
                </Field>
              </FieldGroup>
              {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
              <DialogFooter>
                <Button type="button" variant="outline" disabled={create.isPending} onClick={() => { setError(""); setView("list") }}>
                  {tr("返回")}
                </Button>
                <Button type="submit" disabled={busy || full || !name.trim() || !described || over > 0}>
                  {create.isPending && <Spinner />}{create.isPending ? tr("正在生成…") : tr("创建音色")}
                </Button>
              </DialogFooter>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
