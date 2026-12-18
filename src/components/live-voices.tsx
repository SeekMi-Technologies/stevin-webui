// Your own Live voices (GET/POST /api/live/voices): describe a voice in words, core has it
// generated, and the one you pick is the voice your next call speaks in. Only your own voices
// are listed; a call under way keeps the voice it started with.
import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Check, Trash2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { MenuSelect } from "@/components/menu-select"
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item"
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
const reason = (e: unknown) => (e instanceof ApiError && typeof e.detail === "string" && CODES[e.detail]) || errorText(e)

export function LiveVoicesDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const queries = useQueryClient()
  const list = useQuery({ queryKey: KEY, queryFn: () => api<Voices>("/api/live/voices"), enabled: open })
  const [name, setName] = React.useState("")
  const [prompt, setPrompt] = React.useState("")
  const [traits, setTraits] = React.useState(NO_TRAITS)
  const picked = traits.flatMap((v, i) => (v === ANY ? [] : [TRAITS[i].options[Number(v)][1]]))
  const qualities = picked.length ? `Voice qualities: ${picked.join("; ")}. ` : ""
  const described = (qualities + prompt.trim()).trim()
  // Picking a quality after typing can push the whole description past the cap.
  const over = Math.max(0, described.length - PROMPT_MAX)
  // Shown in the dialog, not as a toast: a toast is one clipped line and these say what to do next.
  const [error, setError] = React.useState("")
  const saved = (next: Voices) => { setError(""); queries.setQueryData(KEY, next) }
  const failed = (e: unknown) => setError(reason(e))
  const create = useMutation({
    mutationFn: () => api<Voices>("/api/live/voices", { method: "POST", body: { name: name.trim(), prompt: described } }),
    onSuccess: (next) => { saved(next); setName(""); setPrompt(""); setTraits(NO_TRAITS); toast.success(tr("音色已创建")) },
    onError: failed,
  })
  const select = useMutation({
    mutationFn: (id: string | null) => api<Voices>("/api/live/voices/selected", { method: "PUT", body: { id } }),
    onSuccess: (next) => { saved(next); toast.success(tr("已更换，下次通话生效")) },
    onError: (e) => { failed(e); void queries.invalidateQueries({ queryKey: KEY }) },
  })
  const remove = useMutation({
    mutationFn: (id: string) => api<Voices>(`/api/live/voices/${encodeURIComponent(id)}`, { method: "DELETE" }),
    onSuccess: (next) => { saved(next); toast.success(tr("音色已删除")) },
    onError: (e) => { failed(e); void queries.invalidateQueries({ queryKey: KEY }) },
  })
  const busy = create.isPending || select.isPending || remove.isPending
  const voices = list.data?.voices ?? []
  const limit = list.data?.limit ?? 0
  const full = voices.length >= limit
  const chosen = voices.find((v) => v.selected)?.id ?? null

  const row = (id: string | null, title: string, description: string) => {
    const on = chosen === id
    return (
      <Item key={id ?? "default"} variant="outline" size="sm" className={cn("flex-nowrap rounded-xl", on && "border-foreground/40")}>
        <ItemMedia variant="icon" className="size-5">{on ? <Check className="text-chart-2" /> : null}</ItemMedia>
        <ItemContent className="min-w-0">
          <ItemTitle className="block w-full truncate" title={title}>{title}{on && <span className="sr-only"> {tr("当前")}</span>}</ItemTitle>
          <ItemDescription className="line-clamp-2 [overflow-wrap:anywhere]">{description}</ItemDescription>
        </ItemContent>
        <ItemActions className="shrink-0">
          {!on && <Button size="sm" variant="outline" disabled={busy} onClick={() => select.mutate(id)}>{tr("使用")}</Button>}
          {id && <Button size="icon-sm" variant="ghost" disabled={busy} aria-label={tr("删除音色 {0}", [title])} onClick={() => remove.mutate(id)}><Trash2 /></Button>}
        </ItemActions>
      </Item>
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85svh] grid-cols-[minmax(0,1fr)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{tr("我的音色")}</DialogTitle>
          <DialogDescription>{tr("用文字描述你想要的声音，生成后只用于你自己的通话，下次通话生效。")}</DialogDescription>
        </DialogHeader>
        {list.isPending ? <div className="flex justify-center py-6"><Spinner /></div>
          : list.isError ? <p className="text-sm text-destructive">{errorText(list.error)}</p>
          : <>
            <ItemGroup className="min-w-0 gap-2">
              {row(null, tr("默认音色"), tr("工作区的标准声音。"))}
              {voices.map((v) => row(v.id, v.name, v.prompt))}
            </ItemGroup>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            {limit > 0 && (
              <form className="flex flex-col gap-4 border-t pt-4" onSubmit={(event) => { event.preventDefault(); if (!busy && !full && name.trim() && described && !over) create.mutate() }}>
                <FieldGroup className="gap-4">
                  <Field>
                    <FieldLabel htmlFor="live-voice-name">{tr("音色名称")}</FieldLabel>
                    <Input id="live-voice-name" value={name} maxLength={NAME_MAX} disabled={create.isPending || full} onChange={(event) => setName(event.target.value)} placeholder={tr("例如：沉稳男声")} />
                  </Field>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {TRAITS.map((trait, i) => (
                      <Field key={trait.label} className="min-w-0 gap-1.5">
                        <FieldLabel htmlFor={`live-voice-trait-${i}`}>{trait.label}</FieldLabel>
                        <MenuSelect id={`live-voice-trait-${i}`} label={trait.label} size="sm" className="w-full" disabled={create.isPending || full} value={traits[i]}
                          onValueChange={(v) => setTraits((was) => was.map((x, j) => (j === i ? v : x)))}
                          options={[{ value: ANY, label: tr("不限") }, ...trait.options.map(([label], n) => ({ value: String(n), label }))]} />
                      </Field>
                    ))}
                  </div>
                  <Field>
                    <FieldLabel htmlFor="live-voice-prompt">{picked.length ? tr("补充描述（可选）") : tr("音色描述")}</FieldLabel>
                    <Textarea id="live-voice-prompt" value={prompt} maxLength={PROMPT_MAX - qualities.length} aria-invalid={over > 0} rows={3} disabled={create.isPending || full} onChange={(event) => setPrompt(event.target.value)}
                      placeholder={tr("例如：三十多岁的男声，低沉温和，语速偏慢，带一点笑意，像深夜电台主持人。")} />
                    <FieldDescription>{over ? tr("描述太长，请删掉 {0} 个字符。", [over]) : full ? tr("最多保存 {0} 个音色，先删除一个再创建。", [limit]) : tr("上面选几项，或直接写：情绪、性格、像谁的说话方式，越具体越接近。生成需要几秒到一分钟。")}</FieldDescription>
                  </Field>
                </FieldGroup>
                <div className="flex justify-end">
                  <Button type="submit" disabled={busy || full || !name.trim() || !described || over > 0}>{create.isPending && <Spinner />}{create.isPending ? tr("正在生成…") : tr("创建音色")}</Button>
                </div>
              </form>
            )}
          </>}
      </DialogContent>
    </Dialog>
  )
}
