import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldDescription, FieldGroup, FieldLabel, FieldSeparator } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { StevinLogo } from "@/components/brand"
import { useDemo } from "@/demo"
import { tr } from "@/i18n"

// Sign in and sign up, outside the console's shell (shadcn's login block): the full logo in a
// light grey over
// one centred Card, 380 wide, on the sidebar's grey. Feishu first (most teams arrive from
// it), then email and password behind an "或" rule; the other page's link under the card.
function AuthShell({ children, foot }: { children: React.ReactNode; foot: React.ReactNode }) {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-6 bg-sidebar p-6">
      <a href="#activity" aria-label="Stevin" className="text-muted-foreground/40"><StevinLogo className="h-7 w-auto" /></a>
      <div className="w-full max-w-[380px]">{children}</div>
      <p className="max-w-[380px] text-center text-xs text-muted-foreground">{foot}</p>
    </div>
  )
}

function FeishuButton({ label }: { label: string }) {
  return (
    <Button type="button" variant="outline" className="w-full" onClick={() => toast(tr("跳转到飞书授权…"))}>
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4"><path fill="currentColor" d="M4 6.5 12 3l8 3.5v.9L12 11 4 7.4zM4 9.6l8 3.6 8-3.6v7.9L12 21l-8-3.5z" opacity=".85" /></svg>
      {label}
    </Button>
  )
}

export function LoginPage() {
  return (
    <AuthShell foot={<>{tr("还没有账号？")}<a href="#signup" className="text-foreground underline underline-offset-4">{tr("注册")}</a></>}>
      <Card className="bg-background">
        <CardHeader className="text-center">
          <CardTitle className="text-xl">{tr("登录 Stevin")}</CardTitle>
          <CardDescription>{tr("使用飞书或工作邮箱登录。")}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => { e.preventDefault(); location.hash = "activity" }}>
            <FieldGroup>
              <Field><FeishuButton label={tr("使用飞书登录")} /></Field>
              <FieldSeparator className="*:data-[slot=field-separator-content]:bg-background">{tr("或")}</FieldSeparator>
              <Field>
                <FieldLabel htmlFor="li-email">{tr("工作邮箱")}</FieldLabel>
                <Input id="li-email" type="email" placeholder="you@company.com" autoComplete="email" required />
              </Field>
              <Field>
                <div className="flex items-center">
                  <FieldLabel htmlFor="li-pw">{tr("密码")}</FieldLabel>
                  <a href="#login" className="ml-auto text-xs text-muted-foreground underline-offset-4 hover:underline" onClick={(e) => { e.preventDefault(); toast(tr("重设密码的链接已发到你的邮箱")) }}>{tr("忘记密码？")}</a>
                </div>
                <Input id="li-pw" type="password" autoComplete="current-password" required />
              </Field>
              <Field><Button type="submit" className="w-full">{tr("登录")}</Button></Field>
            </FieldGroup>
          </form>
        </CardContent>
      </Card>
    </AuthShell>
  )
}

// A new account lands on a first-login workspace (the demo's empty one).
export function SignupPage() {
  const { setFresh } = useDemo()
  return (
    <AuthShell foot={<>{tr("已有账号？")}<a href="#login" className="text-foreground underline underline-offset-4">{tr("登录")}</a> {tr("· 注册即表示同意服务条款和隐私政策。")}</>}>
      <Card className="bg-background">
        <CardHeader className="text-center">
          <CardTitle className="text-xl">{tr("创建你的工作区")}</CardTitle>
          <CardDescription>{tr("集中管理团队的任务、工具和权限。")}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => { e.preventDefault(); setFresh(true); location.hash = "activity"; toast(tr("工作区已创建"), { description: tr("从「开始使用」连接团队工具，设置账号和访问权限。") }) }}>
            <FieldGroup>
              <Field><FeishuButton label={tr("使用飞书注册")} /></Field>
              <FieldSeparator className="*:data-[slot=field-separator-content]:bg-background">{tr("或")}</FieldSeparator>
              <Field>
                <FieldLabel htmlFor="su-name">{tr("你的名字")}</FieldLabel>
                <Input id="su-name" autoComplete="name" required />
              </Field>
              <Field>
                <FieldLabel htmlFor="su-org">{tr("组织名称")}</FieldLabel>
                <Input id="su-org" placeholder={tr("例如 Kuei")} autoComplete="organization" required />
              </Field>
              <Field>
                <FieldLabel htmlFor="su-email">{tr("工作邮箱")}</FieldLabel>
                <Input id="su-email" type="email" placeholder="you@company.com" autoComplete="email" required />
              </Field>
              <Field>
                <FieldLabel htmlFor="su-pw">{tr("密码")}</FieldLabel>
                <Input id="su-pw" type="password" autoComplete="new-password" minLength={8} required />
                <FieldDescription>{tr("至少 8 位。")}</FieldDescription>
              </Field>
              <Field><Button type="submit" className="w-full">{tr("创建工作区")}</Button></Field>
            </FieldGroup>
          </form>
        </CardContent>
      </Card>
    </AuthShell>
  )
}
