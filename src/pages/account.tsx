import { Check, MessageSquare } from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldContent, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemSeparator, ItemTitle } from "@/components/ui/item"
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

export function AccountPage() {
  const { theme, setTheme } = useTheme()
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>登录凭据</CardTitle>
          <CardDescription>修改密码后，所有设备上的会话都会退出，需要重新登录。</CardDescription>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="email">邮箱</FieldLabel>
              <Input id="email" type="email" defaultValue="siyuan.chen@seekmi.ai" autoComplete="email" />
            </Field>
            <Field>
              <FieldLabel htmlFor="pw">新密码</FieldLabel>
              <Input id="pw" type="password" placeholder="留空则保持不变" autoComplete="new-password" />
              <FieldDescription>至少 12 位，建议用密码管理器生成。</FieldDescription>
            </Field>
          </FieldGroup>
        </CardContent>
        <CardFooter className="justify-end border-t"><Button onClick={() => toast("已保存")}>保存</Button></CardFooter>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>聊天身份</CardTitle>
          <CardDescription>Stevin 在聊天里怎么认出你</CardDescription>
        </CardHeader>
        <CardContent>
          <ItemGroup className="gap-0">
            {IDENTITIES.map((x, i) => (
              <div key={x.ch}>
                {i > 0 && <ItemSeparator className="my-0" />}
                <Item className="px-0">
                  <ItemMedia variant="icon" className="size-8 rounded-lg bg-muted"><MessageSquare /></ItemMedia>
                  <ItemContent>
                    <ItemTitle className="font-normal">{x.ch}</ItemTitle>
                    <ItemDescription className="font-mono text-xs">{x.id}</ItemDescription>
                  </ItemContent>
                  <ItemActions>
                    {x.linked ? <Badge variant="success"><Check />已关联</Badge> : <Button size="sm" variant="outline">关联身份</Button>}
                  </ItemActions>
                </Item>
              </div>
            ))}
          </ItemGroup>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>默认模型</CardTitle>
          <CardDescription>对整个工作区生效</CardDescription>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            {MODEL_ROLES.map((m) => (
              <Field key={m.label} orientation="horizontal">
                <FieldContent>
                  <FieldLabel>{m.label}</FieldLabel>
                  <FieldDescription>{m.desc}</FieldDescription>
                </FieldContent>
                <Select defaultValue={m.v} onValueChange={() => toast(`${m.label}已保存`)}>
                  <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
                  <SelectContent>{MODELS.map((x) => <SelectItem key={x} value={x}>{x}</SelectItem>)}</SelectContent>
                </Select>
              </Field>
            ))}
          </FieldGroup>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>外观</CardTitle></CardHeader>
        <CardContent>
          <Field orientation="horizontal">
            <FieldContent>
              <FieldLabel>主题</FieldLabel>
              <FieldDescription>只影响这台设备上的浏览器。</FieldDescription>
            </FieldContent>
            <Select value={theme} onValueChange={(v) => setTheme(v as typeof theme)}>
              <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="light">浅色</SelectItem>
                <SelectItem value="dark">深色</SelectItem>
                <SelectItem value="system">跟随系统</SelectItem>
              </SelectContent>
            </Select>
          </Field>
        </CardContent>
      </Card>
    </div>
  )
}
