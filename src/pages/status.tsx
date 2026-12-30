import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { FileQuestion, Lock, RotateCw, TriangleAlert, WifiOff } from "lucide-react"
import { toast } from "@/lib/toast"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Spinner } from "@/components/ui/spinner"
import { tr } from "@/i18n"
import { api } from "@/lib/api"
import { pathOf } from "@/lib/router"
import { cn } from "cn"
import type { PeopleView } from "@/lib/people"
import { useSession } from "@/session"

const statusTile = "rounded-xl bg-muted"

// The pages a person lands on when something is off: a page that does not exist, insufficient access,
// no network, or a page that failed to load. They share one shadcn Empty, unboxed, in the middle of the page
// column under the usual top bar (the sidebar stays, so the way out is always on screen): a
// 48 icon tile, a 20 semibold title, two lines at most of what happened and what to do, then
// the way forward first (default button) and the alternative after it (outline).
function StatusPage({ icon, code, title, children, actions, details }: {
  icon: React.ReactNode
  code?: string
  title: string
  children: React.ReactNode
  actions: React.ReactNode
  details?: React.ReactNode
}) {
  return (
    <Empty className="min-h-[60svh]">
      <EmptyHeader className="max-w-md">
        <EmptyMedia variant="icon" className={cn(statusTile, "size-12 [&_svg]:size-6")}>{icon}</EmptyMedia>
        {code && <span className="font-mono text-xs text-muted-foreground tabular-nums">{code}</span>}
        <EmptyTitle className="text-xl font-semibold">{title}</EmptyTitle>
        <EmptyDescription>{children}</EmptyDescription>
        {details}
      </EmptyHeader>
      {actions && <EmptyContent className="flex-row justify-center gap-2">{actions}</EmptyContent>}
    </Empty>
  )
}

function useStatusRecovery() {
  const { visible } = useSession()
  if (visible("activity")) return <Button asChild><a href={pathOf("activity")}>{tr("回到活动")}</a></Button>
  if (visible("library")) return <Button asChild><a href={pathOf("library")}>{tr("资料库")}</a></Button>
  return null
}

export function NotFoundPage() {
  const recovery = useStatusRecovery()
  return (
    <StatusPage icon={<FileQuestion />} code="404" title={tr("这个页面不存在")} actions={recovery}>
      {tr("请检查页面地址。")}
    </StatusPage>
  )
}

export function AccessDeniedPage({ page, canReadPeople }: { page: string; canReadPeople: boolean }) {
  const recovery = useStatusRecovery()
  const { data } = useQuery({
    queryKey: ["access-denied-owners"],
    queryFn: () => api<PeopleView>("/api/people?limit=20&role=owner", { redirectOn401: false }),
    enabled: canReadPeople,
    retry: false,
    select: (view) => view.people.filter((person) => person.owner || person.role === "owner"),
  })
  const owners = canReadPeople ? data?.filter((person) => person.name.trim() && person.name !== "—" && person.name !== person.open_id) : undefined
  return (
    <StatusPage
      icon={<Lock />}
      code="403"
      title={tr("你没有权限查看此页面")}
      actions={recovery}
      details={owners?.length ? (
        <div className={cn(statusTile, "mt-2 px-4 py-2 text-sm")}>
          <p className="font-medium">{tr("工作区所有者")}</p>
          <ul className="text-muted-foreground">{owners.map((owner) => <li key={owner.id} className="wrap-anywhere">{owner.name}</li>)}</ul>
        </div>
      ) : undefined}
    >
      {tr("你没有查看「{0}」的权限。请联系工作区所有者开通权限。", [page])}
    </StatusPage>
  )
}

// No network. Shown in place of the page whenever the browser goes offline (and on #offline);
// it comes back by itself once the network does.
export function OfflinePage() {
  const [checking, setChecking] = useState(false)
  const retry = () => {
    setChecking(true)
    setTimeout(() => { setChecking(false); if (navigator.onLine) location.reload(); else toast(tr("网络仍未连接"), { description: tr("网络恢复后页面将自动刷新。") }) }, 900)
  }
  return (
    <StatusPage icon={<WifiOff />} title={tr("网络已断开")} actions={
      <Button onClick={retry} disabled={checking}>{checking ? <Spinner data-icon="inline-start" /> : <RotateCw data-icon="inline-start" />}{checking ? tr("正在检查") : tr("重试")}</Button>
    }>
      {tr("联网后自动恢复，后台任务不受影响。")}
    </StatusPage>
  )
}

// A page that failed to load, or one that broke while drawing: retry first. The code is the
// status core answered with; an error that has none (a page that threw) shows no code.
export function ErrorPage({ error }: { error?: unknown }) {
  const status = (error as { status?: unknown } | undefined)?.status
  return (
    <StatusPage icon={<TriangleAlert />} code={typeof status === "number" && status >= 400 ? String(status) : undefined} title={tr("页面加载失败")} actions={
      <Button onClick={() => location.reload()}><RotateCw data-icon="inline-start" />{tr("重试")}</Button>
    }>
      {tr("可以重试一次。如果还是不行，请联系管理员。")}
    </StatusPage>
  )
}

// Over the page while the browser has no network: what was read stays, and so does a draft.
export function OfflineBanner() {
  return (
    <Alert className="mb-4 border-transparent bg-warning-soft text-warning *:data-[slot=alert-description]:text-warning/90">
      <WifiOff />
      <AlertTitle>{tr("网络已断开")}</AlertTitle>
      <AlertDescription>{tr("当前显示的是断网前的缓存内容，可能并非最新，暂无法保存修改。联网后自动恢复，后台任务不受影响。")}</AlertDescription>
    </Alert>
  )
}
