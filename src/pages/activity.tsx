// Activity: what waits for an approval, then every automation run (console/routers/sessions.py,
// console/routers/automations.py). A run opens as its session.
import { LiveAutomationRuns } from "@/components/automation-runs"
import { PendingApprovals } from "@/components/pending-approvals"

export function ActivityPage({ library = false }: { library?: boolean }) {
  return (
    <div className="flex flex-col gap-6">
      <PendingApprovals />
      <LiveAutomationRuns searchBox={!library} />
    </div>
  )
}
