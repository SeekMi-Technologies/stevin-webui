// Actions Stevin is waiting to be allowed: one card each, on Activity and in their own session.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Hand } from "lucide-react"
import { Button } from "@/components/ui/button"
import { When } from "@/components/when"
import { LoadError } from "@/components/list-states"
import { tr } from "@/i18n"
import { errorText } from "@/lib/api"
import { approvalsQuery, decideApproval, pendingNote, pendingText, type PendingApproval } from "@/lib/approvals"
import { pathOf } from "@/lib/router"
import { toast } from "@/lib/toast"
import { useSession } from "@/session"

export function ApprovalCard({ approval, title, href }: { approval: PendingApproval; title?: string; href?: string }) {
  const queries = useQueryClient()
  const decision = useMutation({
    mutationFn: ({ approve, remember }: { approve: boolean; remember?: boolean }) => decideApproval(approval, approve, remember),
    onSuccess: (answer, { approve }) => {
      if (answer.warning) toast.warning(answer.warning)
      else toast.success(approve ? tr("已批准") : tr("已拒绝"))
    },
    onError: (error) => toast.error(errorText(error)),
    onSettled: () => Promise.all([["approvals"], ["sessions"], ["automations"]].map((queryKey) => queries.invalidateQueries({ queryKey }))),
  })
  const note = pendingNote(approval.calls)
  const heading = title || tr("等待你批准")
  return (
    <section aria-label={heading} className="flex min-w-0 flex-col gap-3 rounded-xl border bg-background p-4 text-sm">
      <div className="flex min-w-0 items-center gap-2">
        <Hand className="size-4 shrink-0 text-warning" aria-hidden="true" />
        {href
          ? <a href={href} className="min-w-0 truncate font-medium underline-offset-2 hover:underline">{heading}</a>
          : <span className="min-w-0 truncate font-medium">{heading}</span>}
        <When value={approval.created} className="ml-auto shrink-0 text-xs text-muted-foreground" />
      </div>
      {note && <p>{note}</p>}
      <pre className="max-h-56 overflow-y-auto rounded-lg bg-secondary px-3 py-2.5 font-mono text-xs leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">{pendingText(approval.calls)}</pre>
      {approval.can_reject || approval.can_approve ? (
        <div className="flex flex-wrap items-center justify-end gap-2">
          {approval.escalated && !approval.can_approve && <p className="mr-auto text-xs text-muted-foreground">{tr("此操作需要另一位管理员批准。")}</p>}
          {approval.can_reject && <Button variant="secondary" disabled={decision.isPending} onClick={() => decision.mutate({ approve: false })}>{tr("拒绝")}</Button>}
          {approval.can_approve && approval.remember_label && <Button variant="secondary" disabled={decision.isPending} onClick={() => decision.mutate({ approve: true, remember: true })}>{tr("批准并始终允许 {0}", [approval.remember_label])}</Button>}
          {approval.can_approve && <Button disabled={decision.isPending} onClick={() => decision.mutate({ approve: true })}>{tr("批准")}</Button>}
        </div>
      ) : <p className="text-muted-foreground">{tr("等待有审批权限的人处理。")}</p>}
    </section>
  )
}

export function PendingApprovals() {
  const { can, visible } = useSession()
  const list = useQuery({
    ...approvalsQuery,
    enabled: can("tasks:approve"),
    refetchInterval: (q) => q.state.error && !q.state.data ? false : 15_000,
  })
  if (list.error && !list.data) return <LoadError title={tr("待审批加载失败")} error={list.error} retry={() => void list.refetch()} />
  const approvals = list.data?.approvals ?? []
  if (!approvals.length) return null
  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-sm font-medium">{tr("待审批")}</h2>
      {approvals.map((a) => (
        <ApprovalCard key={a.approval_id} approval={a} title={a.title || a.query}
          href={a.automation_id && visible("sessions") ? pathOf(`sessions/${encodeURIComponent(a.session_id)}`) : undefined} />
      ))}
    </div>
  )
}
