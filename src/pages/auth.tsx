import { useEffect, useState, type ReactNode } from "react"
import { Monitor, Moon, Sun } from "lucide-react"
import { toast } from "sonner"

import feishuLogo from "@/assets/providers/feishu.png"
import googleLogo from "@/assets/providers/google.png"
import slackLogo from "@/assets/providers/slack.png"
import { StevinLogo } from "@/components/brand"
import { useTheme } from "@/components/theme-provider"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Field, FieldGroup, FieldLabel, FieldSeparator } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { lang, setLang, tr } from "@/i18n"
import { AuthApiError, completeSignIn, isLiveAuth, passwordLogin, sanitizeNext, sendEmailCode, ssoStartUrl, verifyEmailCode, type SsoProvider } from "@/lib/auth-api"
import { marketingUrl } from "@/lib/marketing"
import { DEMO_WORKSPACE_ADDR } from "@/lib/workspace"

const DEFAULT_PROVIDERS: readonly SsoProvider[] = [
  { provider: "feishu", brand: "feishu" },
  { provider: "google", brand: "google" },
  { provider: "slack", brand: "slack" },
]
const SSO_ERRORS: Record<string, string> = {
  "sso_link_required": "请先用现有方式登录，再到账号页面绑定 Slack。",
  "sso_denied": "登录被拒绝。如果你的账号被停用，请联系管理员。",
  "sso_expired": "这个登录链接已过期或已用过，请重新登录。",
  "sso_tenant": "你所在的企业不是这个控制台接入的企业。",
  "sso_unavailable": "这个控制台还没有开通此登录方式。",
  "sso_failed": "登录服务未完成验证，请重试。",
  "sso_no_account": "这个 Google 邮箱还没有账号。请管理员先邀请你，再重新登录。",
  "sso_use_email_code": "Google 无法证明你现在仍拥有这个邮箱（它不是 Gmail 或 Google Workspace 邮箱）。请改用邮箱验证码登录。"
}
const PROVIDER_ART = { feishu: feishuLogo, lark: feishuLogo, google: googleLogo, slack: slackLogo }
const PROVIDER_NAMES = { feishu: "Feishu", lark: "Lark", google: "Google", slack: "Slack" }

function AuthShell({ children }: { children: ReactNode }) {
  const { theme, setTheme } = useTheme()
  const segmentClass = "flex h-6 items-center justify-center rounded-full border-[0.5px] border-transparent text-xs font-semibold text-muted-foreground outline-none aria-pressed:border-border aria-pressed:bg-background aria-pressed:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
  return (
    <main className="flex min-h-svh flex-col items-center bg-sidebar px-5 pt-[13vh] pb-10">
      <div className="flex w-full min-w-0 max-w-[420px] flex-col gap-6">
        <a href="#activity" aria-label="Stevin" className="self-center text-muted-foreground/40">
          <StevinLogo className="h-[30px] w-auto" />
        </a>
        {children}
        <footer className="flex flex-col gap-4">
          <div className="flex items-center justify-center gap-3">
            <nav aria-label={tr("语言")} className="flex rounded-full bg-muted/50 p-0.5">
              {(["zh", "en"] as const).map((value) => (
                <button key={value} type="button" aria-pressed={lang === value} onClick={() => setLang(value)} className={segmentClass + " px-3"}>
                  {value === "zh" ? "中文" : "EN"}
                </button>
              ))}
            </nav>
            <div role="group" aria-label={tr("外观")} className="flex rounded-full bg-muted/50 p-0.5">
              {([{ value: "system", label: tr("跟随系统|登录"), icon: Monitor }, { value: "light", label: tr("浅色"), icon: Sun }, { value: "dark", label: tr("深色"), icon: Moon }] as const).map(({ value, label, icon: Icon }) => (
                <button key={value} type="button" title={label} aria-label={label} aria-pressed={theme === value} onClick={() => setTheme(value)} className={segmentClass + " w-7"}>
                  <Icon className="size-3.5" />
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-2 text-center text-xs text-muted-foreground [&_a]:underline-offset-2 [&_a:hover]:underline">
            <p>{tr("不是你的工作区？")}{" "}<a href={marketingUrl("/signin")}>{tr("登录其他工作区")}</a></p>
            <p>{tr("需要新工作区？")}{" "}<a href={marketingUrl("/get-started")}>{tr("创建新工作区")}</a></p>
          </div>
        </footer>
      </div>
    </main>
  )
}

function LoginHeading() {
  return (
    <div className="flex flex-col gap-2">
      <h1 className="text-[23px] font-medium">{tr("登录")}</h1>
      <p className="text-sm text-muted-foreground">{tr("查看 Stevin 的活动、集成、成员与用量。")}</p>
      <p className="text-xs text-muted-foreground">{DEMO_WORKSPACE_ADDR}.stevin.app</p>
    </div>
  )
}

export function LoginPage({ providers = DEFAULT_PROVIDERS }: { providers?: readonly SsoProvider[] } = {}) {
  const params = new URLSearchParams(window.location.search)
  const next = sanitizeNext(params.get("next"))
  const errorCode = params.get("error") || ""
  const ssoError = Object.hasOwn(SSO_ERRORS, errorCode) ? SSO_ERRORS[errorCode] : undefined
  const [method, setMethod] = useState(params.get("email") ? "code" : "password")
  const [email, setEmail] = useState(params.get("email") || "")
  const [password, setPassword] = useState("")
  const [step, setStep] = useState(1)
  const [sentEmail, setSentEmail] = useState("")
  const [code, setCode] = useState("")
  const [error, setError] = useState("")
  const [sentNotice, setSentNotice] = useState(false)
  const [busy, setBusy] = useState<"password" | "send" | "verify" | null>(null)
  const [resendUntil, setResendUntil] = useState(0)
  const [resendSeconds, setResendSeconds] = useState(0)

  useEffect(() => {
    if (!resendUntil) return
    const timer = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((resendUntil - Date.now()) / 1000))
      setResendSeconds(remaining)
      if (!remaining) window.clearInterval(timer)
    }, 250)
    return () => window.clearInterval(timer)
  }, [resendUntil])

  async function signIn() {
    setError("")
    setBusy("password")
    try {
      completeSignIn(await passwordLogin({ email, password }), next)
    } catch (err) {
      setError(tr(err instanceof AuthApiError && err.status === 401 ? "邮箱或密码不正确。" : "网络错误，请重试。"))
    } finally {
      setBusy(null)
    }
  }

  async function sendCode(resend = false) {
    if (busy || (resend && resendSeconds > 0)) return
    const address = (resend ? sentEmail : email).trim()
    setError("")
    setBusy("send")
    try {
      await sendEmailCode({ email: address })
      setSentEmail(address)
      setCode("")
      setStep(2)
      setSentNotice(true)
      setResendSeconds(60)
      setResendUntil(Date.now() + 60_000)
    } catch {
      setError(tr("网络错误，请重试。"))
    } finally {
      setBusy(null)
    }
  }

  async function verifyCode() {
    setError("")
    setSentNotice(false)
    if (!/^[0-9]{6}$/.test(code)) {
      setError(tr("验证码无效或已过期。"))
      return
    }
    setBusy("verify")
    try {
      completeSignIn(await verifyEmailCode({ email: sentEmail, code }), next)
    } catch (err) {
      setError(tr(err instanceof AuthApiError && err.status === 401 ? "验证码无效或已过期。" : "网络错误，请重试。"))
    } finally {
      setBusy(null)
    }
  }

  const providerLabels = { feishu: tr("用飞书登录"), lark: tr("用 Lark 登录"), google: tr("用 Google 登录"), slack: tr("用 Slack 登录") }
  return (
    <AuthShell>
      <Card className="bg-background py-[22px]">
        <CardContent className="flex flex-col gap-5 px-[26px]">
          {providers.length > 0 && <div className="flex flex-col gap-2.5">
            {providers.map((provider) => (
              <Button key={provider.provider} type="button" variant="outline" className="w-full" onClick={() => {
                if (isLiveAuth) window.location.assign(ssoStartUrl(provider.provider, next))
                else toast(tr("正在跳转到 {0}…", [PROVIDER_NAMES[provider.brand]]))
              }}>
                <img src={PROVIDER_ART[provider.brand]} width="16" height="16" className="size-4" alt="" />
                {providerLabels[provider.brand]}
              </Button>
            ))}
          </div>}
          {ssoError && <p role="alert" className="text-xs text-destructive">{tr(ssoError)}</p>}
          {providers.length > 0 && <FieldSeparator className="*:data-[slot=field-separator-content]:bg-background">{tr("或")}</FieldSeparator>}
          <Tabs value={method} onValueChange={(value) => { setMethod(value); setError("") }} className="gap-4">
            <TabsList aria-label={tr("登录")}>
              <TabsTrigger value="password" disabled={!!busy}>{tr("密码")}</TabsTrigger>
              <TabsTrigger value="code" disabled={!!busy}>{tr("邮箱验证码")}</TabsTrigger>
            </TabsList>
            <TabsContent value="password" className="flex flex-col gap-4">
              <LoginHeading />
              <form onSubmit={(event) => { event.preventDefault(); void signIn() }}>
                <FieldGroup className="gap-4">
                  <Field>
                    <FieldLabel htmlFor="li-email">{tr("邮箱")}</FieldLabel>
                    <Input id="li-email" type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="li-pw">{tr("密码")}</FieldLabel>
                    <Input id="li-pw" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
                  </Field>
                  <p role="alert" className="text-xs text-destructive" hidden={!error}>{error}</p>
                  <Button type="submit" className="w-full" disabled={!!busy}>{busy === "password" ? tr("登录中…") : tr("登录")}</Button>
                </FieldGroup>
              </form>
            </TabsContent>
            <TabsContent value="code" className="flex flex-col gap-4">
              <LoginHeading />
              <form onSubmit={(event) => { event.preventDefault(); if (step === 1) void sendCode(); else void verifyCode() }}>
                <FieldGroup className="gap-4">
                  {step === 1 ? <>
                    <Field>
                      <FieldLabel htmlFor="code-email">{tr("邮箱")}</FieldLabel>
                      <Input id="code-email" type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required />
                    </Field>
                    <p role="alert" className="text-xs text-destructive" hidden={!error}>{error}</p>
                    <Button type="submit" className="w-full" disabled={!!busy}>{busy === "send" ? tr("发送中…") : tr("发送验证码")}</Button>
                  </> : <>
                    <p className="text-sm text-muted-foreground">{tr("输入发送到 {0} 的 6 位验证码。", [sentEmail])}</p>
                    <Field>
                      <FieldLabel htmlFor="code">{tr("6 位验证码")}</FieldLabel>
                      <Input id="code" type="text" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code" placeholder="000000" value={code} onChange={(event) => setCode(event.target.value)} required autoFocus className="text-lg tracking-[.3em] tabular-nums" />
                    </Field>
                    {sentNotice && <p role="status" className="text-xs text-muted-foreground">{tr("如果该邮箱有账号，验证码已发出，10 分钟内有效。")}</p>}
                    <p role="alert" className="text-xs text-destructive" hidden={!error}>{error}</p>
                    <Button type="submit" className="w-full" disabled={!!busy}>{busy === "verify" ? tr("验证中…") : tr("验证并登录")}</Button>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Button type="button" variant="ghost" size="sm" disabled={!!busy || resendSeconds > 0} onClick={() => void sendCode(true)}>
                        {busy === "send" ? tr("发送中…") : resendSeconds > 0 ? tr("{0} 秒后可重发", [resendSeconds]) : tr("重新发送")}
                      </Button>
                      <Button type="button" variant="ghost" size="sm" disabled={!!busy} onClick={() => {
                        setStep(1); setEmail(sentEmail); setError(""); setSentNotice(false); setResendUntil(0); setResendSeconds(0)
                      }}>{tr("换一个邮箱")}</Button>
                    </div>
                  </>}
                </FieldGroup>
              </form>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </AuthShell>
  )
}
