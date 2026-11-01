import { Check } from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Field, FieldContent, FieldDescription, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field"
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

// Account, drawn as Claude's settings: a section (FieldSet) is a heading (FieldLegend) with an
// optional line under it, then settings rows (horizontal Fields): the label and its
// description on the left, the control on the right, a hairline between rows. No cards.
const ROWS = "gap-0 divide-y *:py-4 *:first:pt-5"
const ROW_LABEL = "font-normal"
const ROW_DESC = "text-text-secondary"

export function AccountPage() {
  const { theme, setTheme } = useTheme()
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-8">
      <FieldSet>
        <FieldLegend>登录凭据</FieldLegend>
        <FieldGroup className={ROWS}>
          <Field orientation="responsive">
            <FieldContent><FieldLabel htmlFor="email" className={ROW_LABEL}>邮箱</FieldLabel></FieldContent>
            <Input id="email" type="email" defaultValue="siyuan.chen@seekmi.ai" autoComplete="email" className="w-full @md/field-group:w-72" />
          </Field>
          <Field orientation="responsive">
            <FieldContent>
              <FieldLabel htmlFor="pw" className={ROW_LABEL}>新密码</FieldLabel>
              <FieldDescription className={ROW_DESC}>修改密码后，所有设备上的会话都会退出，需要重新登录。</FieldDescription>
            </FieldContent>
            <Input id="pw" type="password" placeholder="留空则保持不变" autoComplete="new-password" className="w-full @md/field-group:w-72" />
          </Field>
        </FieldGroup>
        <div className="flex justify-end"><Button onClick={() => toast("已保存")}>保存</Button></div>
      </FieldSet>

      <FieldSet>
        <FieldLegend>默认模型</FieldLegend>
        <FieldDescription>对整个工作区生效</FieldDescription>
        <FieldGroup className={ROWS}>
          {MODEL_ROLES.map((m) => (
            <Field key={m.label} orientation="responsive">
              <FieldContent>
                <FieldLabel className={ROW_LABEL}>{m.label}</FieldLabel>
                <FieldDescription className={ROW_DESC}>{m.desc}</FieldDescription>
              </FieldContent>
              <Select defaultValue={m.v} onValueChange={() => toast(`${m.label}已保存`)}>
                <SelectTrigger className="w-full @md/field-group:w-72"><SelectValue /></SelectTrigger>
                <SelectContent>{MODELS.map((x) => <SelectItem key={x} value={x}>{x}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
          ))}
        </FieldGroup>
      </FieldSet>

      <FieldSet>
        <FieldLegend>聊天身份</FieldLegend>
        <FieldDescription>Stevin 在聊天里怎么认出你</FieldDescription>
        <FieldGroup className={ROWS}>
          {IDENTITIES.map((x) => (
            <Field key={x.ch} orientation="responsive">
              <FieldContent>
                <FieldLabel className={ROW_LABEL}>{x.ch}</FieldLabel>
                <FieldDescription className="font-mono text-xs">{x.id}</FieldDescription>
              </FieldContent>
              {x.linked ? <Badge variant="success"><Check />已关联</Badge> : <Button variant="outline">关联身份</Button>}
            </Field>
          ))}
        </FieldGroup>
      </FieldSet>

      <FieldSet>
        <FieldLegend>外观</FieldLegend>
        <FieldGroup className={ROWS}>
          <Field orientation="responsive">
            <FieldContent>
              <FieldLabel className={ROW_LABEL}>主题</FieldLabel>
              <FieldDescription className={ROW_DESC}>只影响这台设备上的浏览器。</FieldDescription>
            </FieldContent>
            {/* Claude's borderless "value ⌄": the Select's trigger with no hairline or fill. */}
            <Select value={theme} onValueChange={(v) => setTheme(v as typeof theme)}>
              <SelectTrigger className="w-auto border-transparent bg-transparent shadow-none hover:bg-accent dark:bg-transparent"><SelectValue /></SelectTrigger>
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
