import { Check } from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Field, FieldContent, FieldDescription, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Switch } from "@/components/ui/switch"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useTheme } from "@/components/theme-provider"

const MODELS = ["gpt-5.1", "gpt-5.1-mini", "claude-sonnet-4.5", "deepseek-v3.2"]
const IDENTITIES = [
  { ch: "飞书", id: "ou_7f3a…c21e", linked: true },
  { ch: "WhatsApp", id: "+86 138 **** 2046", linked: true },
  { ch: "Lark", id: "尚未关联", linked: false },
]
const MODEL_ROLES = [
  { label: "前台对话模型", desc: "飞书和实时对话里直接回你的那个", v: "gpt-5.1-mini" },
  { label: "后台任务模型", desc: "新建任务和审批后的执行", v: "gpt-5.1" },
  { label: "自动化模型", desc: "到点或收到事件触发的运行", v: "gpt-5.1" },
]

// Account, as the console draws it: who you are (avatar, name, role), then sections. A section
// is a heading (FieldLegend, 16 medium) with an optional line under it, over its settings rows
// in a box (a hairline, 12px corners, 20 in): the label (14 medium) and its description (13,
// secondary) on the left, the control on the right, a hairline between rows.
const BOX = "gap-0 rounded-xl border px-5 divide-y *:py-4"
const DESC = "text-xs text-text-secondary"

export function AccountPage() {
  const { theme, setTheme } = useTheme()
  return (
    <div className="flex w-full flex-col gap-8">
      <div className="flex items-center gap-4">
        <Avatar className="size-11"><AvatarFallback className="text-base font-semibold">陈</AvatarFallback></Avatar>
        <div className="flex items-center gap-2">
          <span className="text-base font-semibold">siyuan.chen@seekmi.ai</span>
          <Badge variant="secondary">所有者</Badge>
        </div>
      </div>

      <FieldSet className="gap-3">
        <FieldLegend className="mb-0">登录凭据</FieldLegend>
        <FieldGroup className={BOX}>
          <Field orientation="responsive">
            <FieldContent><FieldLabel htmlFor="email">邮箱</FieldLabel></FieldContent>
            <Input id="email" type="email" defaultValue="siyuan.chen@seekmi.ai" autoComplete="email" className="w-full sm:w-70" />
          </Field>
          <Field orientation="responsive">
            <FieldContent>
              <FieldLabel htmlFor="pw">新密码</FieldLabel>
              <FieldDescription className={DESC}>修改密码后，所有设备上的会话都会退出，需要重新登录。</FieldDescription>
            </FieldContent>
            <Input id="pw" type="password" placeholder="留空则保持不变" autoComplete="new-password" className="w-full sm:w-70" />
          </Field>
        </FieldGroup>
        <div className="flex justify-end"><Button onClick={() => toast("已保存")}>保存</Button></div>
      </FieldSet>

      <FieldSet className="gap-3">
        <div>
          <FieldLegend className="mb-0">默认模型</FieldLegend>
          <FieldDescription>对整个工作区生效</FieldDescription>
        </div>
        <FieldGroup className={BOX}>
          {MODEL_ROLES.map((m) => (
            <Field key={m.label} orientation="responsive">
              <FieldContent>
                <FieldLabel>{m.label}</FieldLabel>
                <FieldDescription className={DESC}>{m.desc}</FieldDescription>
              </FieldContent>
              <div className="flex items-center gap-2">
                <Select defaultValue={m.v}>
                  <SelectTrigger className="w-60"><SelectValue /></SelectTrigger>
                  <SelectContent>{MODELS.map((x) => <SelectItem key={x} value={x}>{x}</SelectItem>)}</SelectContent>
                </Select>
                <Button variant="outline" onClick={() => toast(`${m.label}已保存`)}>保存模型</Button>
              </div>
            </Field>
          ))}
        </FieldGroup>
      </FieldSet>

      <FieldSet className="gap-3">
        <div>
          <FieldLegend className="mb-0">聊天身份</FieldLegend>
          <FieldDescription>Stevin 在聊天里怎么认出你</FieldDescription>
        </div>
        <FieldGroup className={BOX}>
          {IDENTITIES.map((x) => (
            <Field key={x.ch} orientation="horizontal">
              <FieldContent>
                <FieldLabel>{x.ch}</FieldLabel>
                <FieldDescription className="font-mono text-xs">{x.id}</FieldDescription>
              </FieldContent>
              {x.linked ? <Badge variant="success"><Check />已关联</Badge> : (
                <div className="flex items-center gap-2"><Badge variant="warning">未关联</Badge><Button variant="outline">关联身份</Button></div>
              )}
            </Field>
          ))}
        </FieldGroup>
      </FieldSet>

      <FieldSet className="gap-3">
        <div>
          <FieldLegend className="mb-0">语音 Live Agent</FieldLegend>
          <FieldDescription>只保存在这台设备的浏览器里。</FieldDescription>
        </div>
        <FieldGroup className={BOX}>
          <Field orientation="responsive">
            <FieldContent>
              <FieldLabel>麦克风</FieldLabel>
              <FieldDescription className={DESC}>允许使用麦克风后才能看到设备名称。</FieldDescription>
            </FieldContent>
            <Select defaultValue="default">
              <SelectTrigger className="w-full sm:w-70"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="default">系统默认</SelectItem></SelectContent>
            </Select>
          </Field>
          <Field orientation="horizontal">
            <FieldContent>
              <FieldLabel>麦克风权限</FieldLabel>
              <FieldDescription className={DESC}>开始对话时浏览器会询问，也可以现在先允许。</FieldDescription>
            </FieldContent>
            <div className="flex items-center gap-2"><Badge variant="outline">还没允许</Badge><Button variant="outline">允许使用麦克风</Button></div>
          </Field>
          <Field orientation="horizontal">
            <FieldContent>
              <FieldLabel htmlFor="duck">你开口时先压低 Stevin 的声音</FieldLabel>
              <FieldDescription className={DESC}>在本机立刻把 Stevin 的音量降下来，不等服务器判断你是否在打断。</FieldDescription>
            </FieldContent>
            <Switch id="duck" defaultChecked />
          </Field>
          <Field orientation="horizontal">
            <FieldContent>
              <FieldLabel htmlFor="theme">主题</FieldLabel>
              <FieldDescription className={DESC}>只影响这台设备上的浏览器。</FieldDescription>
            </FieldContent>
            {/* Claude's borderless "value ⌄": the Select's trigger with no hairline or fill. */}
            <Select value={theme} onValueChange={(v) => setTheme(v as typeof theme)}>
              <SelectTrigger id="theme" className="w-auto border-transparent bg-transparent shadow-none hover:bg-accent dark:bg-transparent"><SelectValue /></SelectTrigger>
              <SelectContent align="end">
                <SelectItem value="light">浅色</SelectItem>
                <SelectItem value="dark">深色</SelectItem>
                <SelectItem value="system">跟随系统</SelectItem>
              </SelectContent>
            </Select>
          </Field>
        </FieldGroup>
      </FieldSet>
    </div>
  )
}
