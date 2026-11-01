import { useState } from "react"
import type React from "react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldContent, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { DetailGrid, DetailHead, FactsCard } from "@/components/detail"
import { StatusBadge } from "@/components/status"
import { useTheme } from "@/components/theme-provider"

const MODELS = ["gpt-5.1", "gpt-5.1-mini", "claude-sonnet-4.5", "deepseek-v3.2"]
const IDENTITIES = [
  { ch: "飞书", id: "ou_7f3a…c21e", linked: true },
  { ch: "WhatsApp", id: "+86 138 **** 2046", linked: true },
  { ch: "Lark", id: "尚未关联", linked: false },
]
const MODEL_ROLES = [
  { id: "front", label: "前台对话模型", desc: "飞书和实时对话里直接回你的那个", v: "gpt-5.1-mini" },
  { id: "task", label: "后台任务模型", desc: "新建任务和审批后的执行", v: "gpt-5.1" },
  { id: "auto", label: "自动化模型", desc: "到点或收到事件触发的运行", v: "gpt-5.1" },
]
// Every control on the page is the same width, so the right edge of each card lines up.
const CONTROL = "w-full sm:w-60"

// A settings section, the same Card every other page uses: its title and a line under it in
// the head, its rows in the body (label and description left, control right, a hairline
// between rows), and its one Save, when it has one, in the footer.
function Section({ title, description, footer, children }: {
  title: string
  description?: string
  footer?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent><FieldGroup className="gap-0 divide-y *:py-4 *:first:pt-1 *:last:pb-0">{children}</FieldGroup></CardContent>
      {footer && <CardFooter className="justify-end gap-2 border-t bg-transparent">{footer}</CardFooter>}
    </Card>
  )
}

// A short control (a status, a switch) stays beside its label even on a phone (`inline`); a
// field or a select drops under it there.
function Row({ label, description, htmlFor, inline, children }: { label: string; description?: React.ReactNode; htmlFor?: string; inline?: boolean; children: React.ReactNode }) {
  return (
    <Field orientation={inline ? "horizontal" : "responsive"} className="gap-3">
      <FieldContent>
        <FieldLabel htmlFor={htmlFor}>{label}</FieldLabel>
        {description && <FieldDescription className="text-xs">{description}</FieldDescription>}
      </FieldContent>
      <div className="flex shrink-0 items-center gap-3">{children}</div>
    </Field>
  )
}

// Account, laid out like every second-level page: who you are in the head, the settings as
// cards in the main column, the account's facts at the side.
export function AccountPage() {
  const { theme, setTheme } = useTheme()
  const [models, setModels] = useState<Record<string, string>>(() => Object.fromEntries(MODEL_ROLES.map((m) => [m.id, m.v])))
  const [saved, setSaved] = useState(models)
  const dirty = MODEL_ROLES.some((m) => models[m.id] !== saved[m.id])

  return (
    <div className="flex flex-col gap-8">
      <DetailHead
        media="陈"
        title="陈思远"
        badge={<Badge variant="secondary">所有者</Badge>}
        meta={<><span>siyuan.chen@seekmi.ai</span><span>Seekmi 工作区</span></>}
      />

      <DetailGrid aside={<>
        <FactsCard title="概况" rows={[
          ["角色", "所有者"],
          ["工作区", "Seekmi"],
          ["加入于", "2026年3月12日"],
          ["上次登录", "今天 09:14 · Chrome"],
        ]} />
        <Card>
          <CardHeader>
            <CardTitle>退出登录</CardTitle>
            <CardDescription>只退出这台设备。改密码会让所有设备一起退出。</CardDescription>
          </CardHeader>
          <CardContent><Button variant="outline" className="w-full">退出登录</Button></CardContent>
        </Card>
      </>}>
        <Section title="登录凭据" footer={<Button size="sm" onClick={() => toast("已保存")}>保存</Button>}>
          <Row label="邮箱" htmlFor="email">
            <Input id="email" type="email" defaultValue="siyuan.chen@seekmi.ai" autoComplete="email" className={CONTROL} />
          </Row>
          <Row label="新密码" htmlFor="pw" description="改了之后，所有设备上的会话都会退出，需要重新登录。">
            <Input id="pw" type="password" placeholder="留空则保持不变" autoComplete="new-password" className={CONTROL} />
          </Row>
        </Section>

        <Section title="默认模型" description="对整个工作区生效。" footer={<>
          {dirty && <Button variant="ghost" size="sm" onClick={() => setModels(saved)}>还原</Button>}
          <Button size="sm" disabled={!dirty} onClick={() => { setSaved(models); toast("默认模型已保存") }}>保存</Button>
        </>}>
          {MODEL_ROLES.map((m) => (
            <Row key={m.id} label={m.label} description={m.desc}>
              <Select value={models[m.id]} onValueChange={(v) => setModels((all) => ({ ...all, [m.id]: v }))}>
                <SelectTrigger className={CONTROL} aria-label={m.label}><SelectValue /></SelectTrigger>
                <SelectContent>{MODELS.map((x) => <SelectItem key={x} value={x}>{x}</SelectItem>)}</SelectContent>
              </Select>
            </Row>
          ))}
        </Section>

        <Section title="聊天身份" description="Stevin 在聊天里靠这些认出你。">
          {IDENTITIES.map((x) => (
            <Row key={x.ch} inline label={x.ch} description={<span className="font-mono">{x.id}</span>}>
              {x.linked ? <StatusBadge tone="ok">已关联</StatusBadge> : <>
                <StatusBadge tone="idle">未关联</StatusBadge>
                <Button variant="outline" size="sm">关联</Button>
              </>}
            </Row>
          ))}
        </Section>

        <Section title="语音" description="只保存在这台设备的浏览器里。">
          <Row label="麦克风" description="允许使用麦克风后才能看到设备名称。">
            <Select defaultValue="default">
              <SelectTrigger className={CONTROL} aria-label="麦克风"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="default">系统默认</SelectItem></SelectContent>
            </Select>
          </Row>
          <Row inline label="麦克风权限" description="开始对话时浏览器会询问，也可以现在先允许。">
            <StatusBadge tone="warn">还没允许</StatusBadge>
            <Button variant="outline" size="sm">允许</Button>
          </Row>
          <Row inline label="你开口时压低 Stevin 的声音" htmlFor="duck" description="在本机立刻降低音量，不等服务器判断你是否在打断。">
            <Switch id="duck" defaultChecked />
          </Row>
        </Section>

        <Section title="外观" description="只影响这台设备上的浏览器。">
          <Row label="主题" htmlFor="theme">
            <Select value={theme} onValueChange={(v) => setTheme(v as typeof theme)}>
              <SelectTrigger id="theme" className={CONTROL}><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="light">浅色</SelectItem>
                <SelectItem value="dark">深色</SelectItem>
                <SelectItem value="system">跟随系统</SelectItem>
              </SelectContent>
            </Select>
          </Row>
        </Section>
      </DetailGrid>
    </div>
  )
}
