// Tab in the ⌘K palette: write a new session without leaving the page. Tab goes back to the search.
import * as React from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { ArrowUp, CornerDownLeft } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Kbd } from "@/components/ui/kbd"
import { Spinner } from "@/components/ui/spinner"
import { tr } from "@/i18n"
import { api, errorText } from "@/lib/api"
import { addDemoTask, taskTitle } from "@/lib/new-task"
import { navigate } from "@/lib/router"
import { toast } from "@/lib/toast"
import { useSession } from "@/session"

export function CommandCompose({ text, onTextChange, onSearch, close }: { text: string; onTextChange: (text: string) => void; onSearch: () => void; close: () => void }) {
  const { live, visible } = useSession()
  const queries = useQueryClient()
  const goal = text.trim()
  const sent = (id: string | number) => {
    toast.success(tr("任务已提交"), { description: taskTitle(goal) })
    close()
    if (visible("activity")) navigate(`activity/${encodeURIComponent(id)}`)
  }
  const creation = useMutation({
    mutationFn: () => api<{ id: string }>("/api/tasks", { method: "POST", body: { title: taskTitle(goal), goal } }),
    onSuccess: ({ id }) => sent(id),
    onError: (error) => toast.error(errorText(error)),
    onSettled: () => queries.invalidateQueries({ queryKey: ["tasks"] }),
  })
  const send = () => {
    if (!goal || creation.isPending) return
    if (live) creation.mutate()
    else sent(addDemoTask(goal).id)
  }
  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing || e.shiftKey || e.altKey || e.metaKey || e.ctrlKey) return
    if (e.key === "Enter") { e.preventDefault(); send() }
    if (e.key === "Tab") { e.preventDefault(); if (!creation.isPending) onSearch() }
  }
  return (
    <div className="p-2">
      <div className="rounded-lg border bg-card focus-within:border-ring/60">
        <textarea
          autoFocus
          value={text}
          onChange={(e) => onTextChange(e.target.value)}
          onFocus={(e) => e.target.setSelectionRange(e.target.value.length, e.target.value.length)}
          onKeyDown={onKeyDown}
          readOnly={creation.isPending}
          rows={3}
          placeholder={tr("输入你想让 Stevin 帮忙处理的事…")}
          aria-label={tr("新建|对话")}
          className="block field-sizing-content max-h-[40vh] w-full resize-none bg-transparent px-3.5 pt-3 text-sm leading-relaxed placeholder:text-muted-foreground focus:outline-none"
        />
        <div className="flex justify-end p-2">
          <Button size="icon-sm" className="size-8 rounded-lg" disabled={!goal || creation.isPending} onClick={send} aria-label={tr("发送")}>
            {creation.isPending ? <Spinner /> : <ArrowUp />}
          </Button>
        </div>
      </div>
      <div aria-hidden="true" className="flex items-center gap-5 px-2 pt-2.5 pb-1 text-xs text-muted-foreground max-sm:hidden">
        <span className="flex items-center gap-1.5">{tr("发送")}<Kbd><CornerDownLeft /></Kbd></span>
        <span className="ml-auto flex items-center gap-1.5">{tr("搜索")}<Kbd>Tab</Kbd></span>
      </div>
    </div>
  )
}
