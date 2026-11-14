import { useEffect, useRef, useState, type ReactNode } from "react"
import { Eye, EyeOff, Monitor, Moon, Sun } from "lucide-react"
import { REGEXP_ONLY_DIGITS } from "input-otp"
import { toast } from "sonner"

import feishuLogo from "@/assets/providers/feishu.png"
import googleLogo from "@/assets/providers/google.png"
import slackLogo from "@/assets/providers/slack.png"
import { StevinLogo } from "@/components/brand"
import { useTheme } from "@/components/theme-provider"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Field, FieldError, FieldGroup, FieldLabel, FieldSeparator } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp"
import { Spinner } from "@/components/ui/spinner"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { lang, setLang, tr } from "@/i18n"
import { AuthApiError, completeSignIn, isLiveAuth, passwordLogin, sanitizeNext, sendEmailCode, ssoStartUrl, verifyEmailCode, type SsoProvider } from "@/lib/auth-api"
import { marketingUrl } from "@/lib/marketing"
import { DEMO_WORKSPACE_ADDR } from "@/lib/workspace"
import { useQuery } from "@tanstack/react-query"
import { api, type LoginOptions } from "@/lib/api"

// The buttons' order, whatever order core lists the providers in.
const PROVIDER_ORDER: readonly SsoProvider["provider"][] = ["slack", "google", "feishu"]
const DEFAULT_PROVIDERS: readonly SsoProvider[] = [
  { provider: "slack", brand: "slack" },
  { provider: "google", brand: "google" },
  { provider: "feishu", brand: "feishu" },
]
const byOrder = (providers: readonly SsoProvider[]) => [...providers].sort((a, b) => PROVIDER_ORDER.indexOf(a.provider) - PROVIDER_ORDER.indexOf(b.provider))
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
// Two doors into the same session, as core's login.html: a password, or a six-digit code
// mailed to the account's address. Password first, the code side a link beside the password
// label (忘记密码？); an invitation (?email=) opens the code side, because the invited person
// has no password yet.
type LoginMethod = "password" | "code"

const PROVIDER_ART = { feishu: feishuLogo, lark: feishuLogo, google: googleLogo, slack: slackLogo }
const PROVIDER_NAMES = { feishu: "Feishu", lark: "Lark", google: "Google", slack: "Slack" }

function AuthShell({ children }: { children: ReactNode }) {
  const { theme, setTheme } = useTheme()
  const segmentClass = "h-6 min-w-0 rounded-full text-xs leading-5 font-semibold text-muted-foreground data-[state=on]:bg-background data-[state=on]:text-foreground"
  return (
    <main className="auth-size-a flex min-h-svh flex-col items-center justify-center bg-sidebar px-5 pt-[max(40px,6vh)] pb-[max(40px,12vh)]">
      <div className="flex w-full min-w-0 max-w-[440px] flex-col gap-6">
        <a href="/" aria-label="Stevin" className="self-center text-muted-foreground/40">
          <StevinLogo className="h-[30px] w-auto" />
        </a>
        {children}
        <footer className="flex flex-col gap-4">
          <div className="flex items-center justify-center gap-3">
            <ToggleGroup type="single" value={lang} onValueChange={(value) => { if (value === "zh" || value === "en") setLang(value) }} aria-label={tr("语言")} size="sm" spacing={0.5} className="rounded-full bg-muted/50 p-0.5">
              {(["zh", "en"] as const).map((value) => (
                <ToggleGroupItem key={value} value={value} className={segmentClass + " px-3"}>
                  {value === "zh" ? "中文" : "EN"}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <ToggleGroup type="single" value={theme} onValueChange={(value) => { if (value === "system" || value === "light" || value === "dark") setTheme(value) }} aria-label={tr("外观")} size="sm" spacing={0.5} className="rounded-full bg-muted/50 p-0.5">
              {([{ value: "system", label: tr("跟随系统|登录"), icon: Monitor }, { value: "light", label: tr("浅色"), icon: Sun }, { value: "dark", label: tr("深色"), icon: Moon }] as const).map(({ value, label, icon: Icon }) => (
                <ToggleGroupItem key={value} value={value} title={label} aria-label={label} className={segmentClass + " w-7 px-0"}>
                  <Icon className="size-3.5" />
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
          <p className="flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 text-center text-sm leading-5 text-muted-foreground [&_a]:whitespace-nowrap [&_a]:underline-offset-2 [&_a:hover]:underline">
            <a href={marketingUrl("/signin")}>{tr("换个工作区")}</a>
            <span aria-hidden="true">·</span>
            <a href={marketingUrl("/get-started")}>{tr("创建工作区")}</a>
          </p>
        </footer>
      </div>
    </main>
  )
}

function LoginHeading() {
  return (
    // 登录 kuei, as Slack's "Sign in to Acme": the workspace named as the sidebar names it (the
    // host's first label).
    <h1 className="text-xl leading-7 font-medium [overflow-wrap:anywhere]">{tr("登录 {0}", [isLiveAuth ? window.location.hostname.split(".")[0] : DEMO_WORKSPACE_ADDR])}</h1>
  )
}

// The SSO buttons core is ready to serve (GET /api/login-options). Until they arrive, and when
// that read fails, sign-in by email code still works and no button points at a dead provider.
function useLiveProviders(): readonly SsoProvider[] | undefined {
  const { data } = useQuery({
    queryKey: ["login-options"],
    queryFn: () => api<LoginOptions>("/api/login-options", { redirectOn401: false }),
    enabled: isLiveAuth,
    staleTime: Infinity,
  })
  if (!isLiveAuth) return undefined
  return byOrder((data?.sso_providers ?? []).flatMap((p): SsoProvider[] => {
    if (p.key === "feishu") return [{ provider: "feishu", brand: p.brand === "lark" ? "lark" : "feishu" }]
    if (p.key === "google") return [{ provider: "google", brand: "google" }]
    if (p.key === "slack") return [{ provider: "slack", brand: "slack" }]
    return [] // a provider this build has no button for
  }))
}

export function LoginPage({ providers: given }: { providers?: readonly SsoProvider[] } = {}) {
  const live = useLiveProviders()
  const providers = given ? byOrder(given) : live ?? DEFAULT_PROVIDERS
  const params = new URLSearchParams(window.location.search)
  const next = sanitizeNext(params.get("next"))
  const errorCode = params.get("error") || ""
  const ssoError = Object.hasOwn(SSO_ERRORS, errorCode) ? SSO_ERRORS[errorCode] : undefined
  const [method, setMethod] = useState<LoginMethod>(params.get("email") ? "code" : "password")
  const [email, setEmail] = useState(params.get("email") || "")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [step, setStep] = useState(1)
  const [sentEmail, setSentEmail] = useState("")
  const [code, setCode] = useState("")
  const [error, setError] = useState("")
  const [busy, setBusy] = useState<"login" | "send" | "verify" | null>(null)
  const [resendUntil, setResendUntil] = useState(0)
  const [resendSeconds, setResendSeconds] = useState(0)
  const requestPending = useRef(false)

  useEffect(() => {
    if (!resendUntil) return
    const timer = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((resendUntil - Date.now()) / 1000))
      setResendSeconds(remaining)
      if (!remaining) window.clearInterval(timer)
    }, 250)
    return () => window.clearInterval(timer)
  }, [resendUntil])

  function switchMethod(value: string) {
    if (value !== "password" && value !== "code") return
    setMethod(value)
    setError("")
  }

  async function loginWithPassword() {
    if (requestPending.current) return
    requestPending.current = true
    setError("")
    setBusy("login")
    try {
      completeSignIn(await passwordLogin({ email: email.trim(), password }), next)
    } catch (err) {
      setError(tr(err instanceof AuthApiError && err.status === 401 ? "邮箱或密码不正确。" : err instanceof AuthApiError && err.status === 429 ? "尝试次数过多，请稍后再试。" : "网络错误，请重试。"))
    } finally {
      requestPending.current = false
      setBusy(null)
    }
  }

  async function sendCode(resend = false) {
    if (requestPending.current || (resend && resendSeconds > 0)) return
    requestPending.current = true
    const address = (resend ? sentEmail : email).trim()
    setError("")
    setBusy("send")
    try {
      await sendEmailCode({ email: address })
      setSentEmail(address)
      setCode("")
      setStep(2)
      setResendSeconds(60)
      setResendUntil(Date.now() + 60_000)
    } catch {
      setError(tr("网络错误，请重试。"))
    } finally {
      requestPending.current = false
      setBusy(null)
    }
  }

  async function verifyCode(value: string) {
    if (requestPending.current) return
    setError("")
    if (!/^[0-9]{6}$/.test(value)) {
      setError(tr("验证码无效或已过期。"))
      return
    }
    requestPending.current = true
    setBusy("verify")
    try {
      completeSignIn(await verifyEmailCode({ email: sentEmail, code: value }), next)
    } catch (err) {
      setError(tr(err instanceof AuthApiError && err.status === 401 ? "验证码无效或已过期。" : "网络错误，请重试。"))
    } finally {
      requestPending.current = false
      setBusy(null)
    }
  }

  const providerLabels = { feishu: tr("用飞书登录"), lark: tr("用 Lark 登录"), google: tr("用 Google 登录"), slack: tr("用 Slack 登录") }
  return (
    <AuthShell>
      <Card className="bg-background py-[22px]">
        <CardContent className="flex flex-col gap-5 px-[26px]">
          {step === 1 ? <>
            <LoginHeading />
            {method === "password" ? (
              <form key="password" onSubmit={(event) => { event.preventDefault(); void loginWithPassword() }}>
                <FieldGroup className="gap-4">
                  <Field>
                    <FieldLabel htmlFor="email">{tr("邮箱")}</FieldLabel>
                    <Input className="h-9 text-sm" id="email" type="email" autoComplete="username" placeholder="you@company.com" autoFocus value={email} onChange={(event) => setEmail(event.target.value)} required disabled={!!busy} />
                  </Field>
                  {/* The label row carries 忘记密码 at its right, but in the DOM the link comes after
                      the input so Tab goes 邮箱 → 密码 → the link, not through the link first. */}
                  <Field className="grid grid-cols-[1fr_auto] gap-x-3">
                    <FieldLabel htmlFor="password" className="col-start-1 row-start-1">{tr("密码")}</FieldLabel>
                    {/* The same Input as 邮箱 (so the two boxes match), the eye laid over its right end. */}
                    <div className="relative col-span-2 row-start-2">
                      <Input className="h-9 pr-10 text-sm" id="password" type={showPassword ? "text" : "password"} autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required disabled={!!busy} aria-invalid={!!error} aria-describedby={error ? "password-error" : undefined} />
                      <Button type="button" variant="ghost" size="icon-xs" className="absolute top-1/2 right-1.5 size-7 h-7! -translate-y-1/2 rounded-full text-muted-foreground hover:text-foreground aria-pressed:text-foreground" aria-label={showPassword ? tr("隐藏密码") : tr("显示密码")} aria-pressed={showPassword} disabled={!!busy} onClick={() => setShowPassword((on) => !on)}>{showPassword ? <EyeOff /> : <Eye />}</Button>
                    </div>
                    <Button type="button" variant="link" size="sm" className="col-start-2 row-start-1 h-auto p-0 text-sm font-normal text-muted-foreground" disabled={!!busy} onClick={() => switchMethod("code")}>{tr("忘记密码？用验证码登录")}</Button>
                    {error && <FieldError id="password-error" className="col-span-2 row-start-3">{error}</FieldError>}
                  </Field>
                  <Button type="submit" className="h-9 w-full" disabled={!!busy}>{busy === "login" && <Spinner aria-hidden="true" />}{busy === "login" ? tr("登录中…") : tr("登录")}</Button>
                </FieldGroup>
              </form>
            ) : (
              <form key="code" onSubmit={(event) => { event.preventDefault(); void sendCode() }}>
                <FieldGroup className="gap-4">
                  <Field>
                    <FieldLabel htmlFor="code-email">{tr("邮箱")}</FieldLabel>
                    <Input className="h-9 text-sm" id="code-email" type="email" autoComplete="username" placeholder="you@company.com" autoFocus value={email} onChange={(event) => setEmail(event.target.value)} required disabled={!!busy} aria-invalid={!!error} aria-describedby={error ? "code-email-error" : undefined} />
                    {error && <FieldError id="code-email-error">{error}</FieldError>}
                  </Field>
                  <Button type="submit" className="h-9 w-full" disabled={!!busy}>{busy === "send" && <Spinner aria-hidden="true" />}{busy === "send" ? tr("发送中…") : tr("发送验证码")}</Button>
                  <Button type="button" variant="link" size="sm" className="h-auto self-center p-0 text-sm font-normal text-muted-foreground" disabled={!!busy} onClick={() => switchMethod("password")}>{tr("改用密码登录")}</Button>
                </FieldGroup>
              </form>
            )}
            {ssoError && <Alert variant="destructive"><AlertDescription>{tr(ssoError)}</AlertDescription></Alert>}
            {providers.length > 0 && <>
              <FieldSeparator className="*:data-[slot=field-separator-content]:bg-background">{tr("或")}</FieldSeparator>
              <div className="flex flex-col gap-2.5">
                {providers.map((provider) => (
                  <Button key={provider.provider} type="button" variant="outline" className="h-9 w-full" disabled={!!busy} onClick={() => {
                    if (isLiveAuth) window.location.assign(ssoStartUrl(provider.provider, next))
                    else toast(tr("正在跳转到 {0}…", [PROVIDER_NAMES[provider.brand]]))
                  }}>
                    <img src={PROVIDER_ART[provider.brand]} width="16" height="16" className="size-4" alt="" />
                    {providerLabels[provider.brand]}
                  </Button>
                ))}
              </div>
            </>}
          </> : <>
            <div className="flex flex-col gap-2">
              <h1 className="text-xl leading-7 font-medium">{tr("查收邮箱验证码")}</h1>
              <p id="code-notice" className="text-sm text-muted-foreground">{tr("如果该邮箱有账号，验证码已发出，10 分钟内有效。")}</p>
              <p id="code-hint" className="text-sm break-words text-muted-foreground">{tr("输入发送到 {0} 的 6 位验证码。", [sentEmail])}</p>
              <p className="text-sm text-muted-foreground">{tr("登录后可在账户页设置新密码。")}</p>
            </div>
            <form noValidate onSubmit={(event) => { event.preventDefault(); void verifyCode(code) }}>
              <FieldGroup className="gap-4">
                <Field>
                  <FieldLabel htmlFor="code">{tr("6 位验证码")}</FieldLabel>
                  <InputOTP id="code" maxLength={6} pattern={REGEXP_ONLY_DIGITS} inputMode="numeric" autoComplete="one-time-code" autoFocus required value={code} onChange={(value) => {
                    setCode(value)
                    if (value.length === 6) void verifyCode(value)
                  }} disabled={!!busy} aria-invalid={!!error} aria-describedby={"code-notice code-hint" + (error ? " code-error" : "")} containerClassName="w-full">
                    <InputOTPGroup className="w-full">
                      {Array.from({ length: 6 }, (_, index) => <InputOTPSlot key={index} index={index} aria-invalid={!!error} className="h-12 min-w-0 flex-1 text-lg" />)}
                    </InputOTPGroup>
                  </InputOTP>
                </Field>
                {error && <FieldError id="code-error" className="-mt-2">{error}</FieldError>}
                <Button type="submit" className="h-9 w-full" disabled={!!busy}>{busy === "verify" && <Spinner aria-hidden="true" />}{busy === "verify" ? tr("验证中…") : tr("验证并登录")}</Button>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Button type="button" variant="ghost" size="sm" className="text-sm leading-5" disabled={!!busy || resendSeconds > 0} onClick={() => void sendCode(true)}>
                    {busy === "send" ? tr("发送中…") : resendSeconds > 0 ? tr("{0} 秒后可重发", [resendSeconds]) : tr("重新发送")}
                  </Button>
                  <Button type="button" variant="ghost" size="sm" className="text-sm leading-5" disabled={!!busy} onClick={() => {
                    setStep(1); setEmail(sentEmail); setCode(""); setError(""); setResendUntil(0); setResendSeconds(0)
                  }}>{tr("换一个邮箱")}</Button>
                </div>
              </FieldGroup>
            </form>
          </>}
        </CardContent>
      </Card>
    </AuthShell>
  )
}
