import type { ReactNode } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldGroup, FieldLabel, FieldSeparator } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { StevinMark } from "@/components/brand"
import { lang, setLang, tr } from "@/i18n"
import { marketingUrl } from "@/lib/marketing"
import { DEMO_WORKSPACE_ADDR } from "@/lib/workspace"

function AuthShell({ children }: { children: ReactNode }) {
  return (
    <main className="grid min-h-svh grid-cols-[minmax(0,1fr)] place-items-center bg-sidebar px-5 py-6">
      <div className="flex w-full min-w-0 max-w-[400px] flex-col gap-6">
        {children}
        <nav aria-label={tr("语言")} className="flex justify-center">
          <div className="flex rounded-full bg-sidebar p-0.5">
            {(["zh", "en"] as const).map((value) => (
              <button key={value} type="button" aria-pressed={lang === value} onClick={() => setLang(value)}
                className="flex h-6 items-center rounded-full border-[0.5px] border-transparent px-3 text-xs font-semibold text-muted-foreground outline-none aria-pressed:border-border aria-pressed:bg-background aria-pressed:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50">
                {value === "zh" ? "中文" : "English"}
              </button>
            ))}
          </div>
        </nav>
      </div>
    </main>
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
  const helperClass = "text-center text-xs text-muted-foreground [&_a]:underline [&_a]:underline-offset-2"
  return (
    <AuthShell>
      <Card className="bg-background">
        <CardHeader className="gap-4 text-center">
          <a href="#activity" aria-label="Stevin" className="justify-self-center text-muted-foreground/20">
            <StevinMark className="size-12" />
          </a>
          <div className="flex flex-col gap-2">
            <CardTitle><h1 className="text-xl font-medium">{tr("登录 Stevin")}</h1></CardTitle>
            <p className="text-sm text-text-secondary">{DEMO_WORKSPACE_ADDR}.stevin.app</p>
            <CardDescription>{tr("使用飞书或工作邮箱登录。")}</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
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
          <p className={helperClass}>
            {tr("继续即表示你同意 Stevin 的")}<a href={marketingUrl("/legal/terms-conditions")}>{tr("服务条款")}</a>{tr("并知悉我们的")}<a href={marketingUrl("/legal/privacy-policy")}>{tr("隐私政策")}</a>{tr("。")}
          </p>
          <p className={helperClass}>
            {tr("不是你的工作区？")}{" "}<a href={marketingUrl("/signin")}>{tr("登录其他工作区")}</a>
          </p>
          <p className={helperClass}>
            {tr("需要新工作区？")}{" "}<a href={marketingUrl("/get-started")}>{tr("创建新工作区")}</a>
          </p>
        </CardContent>
      </Card>
    </AuthShell>
  )
}
