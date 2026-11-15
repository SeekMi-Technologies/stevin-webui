import { useState } from "react"
import { Check, Copy, FileQuestion, RotateCw, Search, TriangleAlert, WifiOff } from "lucide-react"
import { toast } from "sonner"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Spinner } from "@/components/ui/spinner"
import { tr } from "@/i18n"

// The pages a person lands on when something is off: a page that does not exist, no network,
// a page that failed to load. All three are one shadcn Empty, unboxed, in the middle of the page
// column under the usual top bar (the sidebar stays, so the way out is always on screen): a
// 48 icon tile, a 20 semibold title, two lines at most of what happened and what to do, then
// the way forward first (default button) and the alternative after it (outline).
function StatusPage({ icon, code, title, children, actions }: {
  icon: React.ReactNode
  code?: string
  title: string
  children: React.ReactNode
  actions: React.ReactNode
}) {
  return (
    <Empty className="min-h-[60svh]">
      <EmptyHeader className="max-w-md">
        <EmptyMedia variant="icon" className="size-12 rounded-xl [&_svg]:size-6">{icon}</EmptyMedia>
        {code && <span className="font-mono text-xs text-muted-foreground tabular-nums">{code}</span>}
        <EmptyTitle className="text-xl font-semibold">{title}</EmptyTitle>
        <EmptyDescription>{children}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent className="flex-row justify-center gap-2">{actions}</EmptyContent>
    </Empty>
  )
}

export function NotFoundPage() {
  return (
    <StatusPage icon={<FileQuestion />} code="404" title={tr("这个页面不存在")} actions={<>
      <Button asChild><a href="/">{tr("回到活动")}</a></Button>
      <Button variant="outline" onClick={() => window.dispatchEvent(new CustomEvent("hl:search"))}><Search data-icon="inline-start" />{tr("搜索")}</Button>
    </>}>
      {tr("请检查地址，或返回活动页。")}
    </StatusPage>
  )
}

// No network. Shown in place of the page whenever the browser goes offline (and on #offline);
// it comes back by itself once the network does.
export function OfflinePage() {
  const [checking, setChecking] = useState(false)
  const retry = () => {
    setChecking(true)
    setTimeout(() => { setChecking(false); if (navigator.onLine) location.reload(); else toast(tr("还是没有网络"), { description: tr("连上之后这一页会自动恢复。") }) }, 900)
  }
  return (
    <StatusPage icon={<WifiOff />} title={tr("网络已断开")} actions={
      <Button onClick={retry} disabled={checking}>{checking ? <Spinner data-icon="inline-start" /> : <RotateCw data-icon="inline-start" />}{checking ? tr("正在检查") : tr("重试")}</Button>
    }>
      {tr("联网后自动恢复，后台任务不受影响。")}
    </StatusPage>
  )
}

// A page that failed to load: the error's id to hand an admin, retry first.
export function ErrorPage() {
  const id = "ERR-7F3A21"
  const [copied, setCopied] = useState(false)
  return (
    <StatusPage icon={<TriangleAlert />} code="500" title={tr("这一页没能加载")} actions={<>
      <Button onClick={() => location.reload()}><RotateCw data-icon="inline-start" />{tr("重试")}</Button>
      <Button variant="outline" onClick={() => { navigator.clipboard?.writeText(id).catch(() => {}); setCopied(true); setTimeout(() => setCopied(false), 1500) }}>
        {copied ? <Check data-icon="inline-start" /> : <Copy data-icon="inline-start" />}{tr("复制错误编号")}
      </Button>
    </>}>
      {tr("可以重试一次。如果还是不行，把错误编号")} <code className="font-mono text-foreground">{id}</code> {tr("发给管理员。")}
    </StatusPage>
  )
}

// Over the page while the browser has no network: what was read stays, and so does a draft.
export function OfflineBanner() {
  return (
    <Alert className="mb-4 border-transparent bg-warning-soft text-warning *:data-[slot=alert-description]:text-warning/90">
      <WifiOff />
      <AlertTitle>{tr("网络已断开")}</AlertTitle>
      <AlertDescription>{tr("下面是断开前的内容，可能不是最新的；现在的修改保存不了。联网后自动恢复，后台任务不受影响。")}</AlertDescription>
    </Alert>
  )
}
