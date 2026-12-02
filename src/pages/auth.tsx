import { useEffect, useRef, useState, type ReactNode } from "react"
import { ArrowLeft, ArrowUpRight, Check, Eye, EyeOff, TriangleAlert } from "lucide-react"
import { REGEXP_ONLY_DIGITS } from "input-otp"
import { Popover } from "radix-ui"
import { toast } from "@/lib/toast"

import feishuLogo from "@/assets/providers/feishu.png"
import googleLogo from "@/assets/providers/google.png"
import slackLogo from "@/assets/providers/slack.png"
import { StevinLogo } from "@/components/brand"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldSeparator } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp"
import { Spinner } from "@/components/ui/spinner"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { lang, setLang, tr } from "@/i18n"
import { AuthApiError, completeSignIn, isLiveAuth, passwordLogin, sanitizeNext, sendEmailCode, ssoStartUrl, verifyEmailCode, type SsoProvider } from "@/lib/auth-api"
import { marketingUrl } from "@/lib/marketing"
import { DEMO_WORKSPACE_ADDR } from "@/lib/workspace"
import { useQuery } from "@tanstack/react-query"
import { api, ApiError, type LoginOptions } from "@/lib/api"

// The buttons' order, whatever order core lists the providers in. Lark is 飞书 abroad: the same
// provider, so a workspace sees one of the two; the demo lists both.
const BRAND_ORDER: readonly SsoProvider["brand"][] = ["slack", "google", "feishu", "lark"]
const DEFAULT_PROVIDERS: readonly SsoProvider[] = [
  { provider: "slack", brand: "slack" },
  { provider: "google", brand: "google" },
  { provider: "feishu", brand: "feishu" },
  { provider: "feishu", brand: "lark" },
]
const byOrder = (providers: readonly SsoProvider[]) => [...providers].sort((a, b) => BRAND_ORDER.indexOf(a.brand) - BRAND_ORDER.indexOf(b.brand))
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
// mailed to the account's address. The address first, alone; then the
// password for it, with 发送验证码 a link away; then the code. An invitation (?email=) starts
// at the second step with its address filled in.
type LoginStep = "email" | "password" | "code"
type LoginMethod = "password" | "code"

const PROVIDER_ART = { feishu: feishuLogo, lark: feishuLogo, google: googleLogo, slack: slackLogo }
const PROVIDER_NAMES = { feishu: "Feishu", lark: "Lark", google: "Google", slack: "Slack" }

// Changing the language reloads the page; the address already typed crosses the reload.
const KEPT_EMAIL = "hl-login-email"
function keepEmail() {
  const typed = document.querySelector<HTMLInputElement>("input#email")?.value
  try { if (typed) sessionStorage.setItem(KEPT_EMAIL, typed) } catch { /* private window */ }
}
function keptEmail() {
  try { const kept = sessionStorage.getItem(KEPT_EMAIL); sessionStorage.removeItem(KEPT_EMAIL); return kept ?? "" } catch { return "" }
}

function AuthLanguageMenu() {
  const [openMode, setOpenMode] = useState<"hover" | "activation" | null>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const label = tr("语言")

  return (
    <div
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") setOpenMode((current) => current ?? "hover")
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === "mouse" && !event.currentTarget.contains(document.activeElement)) {
          setOpenMode((current) => current === "hover" ? null : current)
        }
      }}
    >
      <Popover.Root open={openMode !== null} onOpenChange={(open) => setOpenMode(open ? "activation" : null)}>
        <Popover.Trigger
          ref={trigger}
          className="relative min-h-6 cursor-pointer rounded-sm underline-offset-4 hover:text-foreground hover:underline focus-visible:text-foreground focus-visible:underline data-[state=open]:text-foreground data-[state=open]:underline max-sm:after:absolute max-sm:after:top-1/2 max-sm:after:left-1/2 max-sm:after:-translate-x-1/2 max-sm:after:-translate-y-1/2 max-sm:after:h-[max(100%,2.5rem)] max-sm:after:w-[max(100%,2.5rem)] max-sm:after:content-['']"
          onClick={(event) => {
            if (openMode === "hover") {
              event.preventDefault()
              setOpenMode("activation")
            }
          }}
        >
          {label}
        </Popover.Trigger>
        <Popover.Content
          side="bottom"
          align="end"
          avoidCollisions={false}
          className="z-50 pt-1"
          aria-label={label}
          onOpenAutoFocus={(event) => event.preventDefault()}
          onCloseAutoFocus={(event) => event.preventDefault()}
          onEscapeKeyDown={() => {
            if (trigger.current?.parentElement?.contains(document.activeElement)) trigger.current.focus()
          }}
        >
          <div className="min-w-28 rounded-lg bg-popover p-1 text-sm text-popover-foreground shadow-lg ring-1 ring-foreground/10">
            {([{ value: "en", label: "English", locale: "en" }, { value: "zh", label: "简体中文", locale: "zh-CN" }] as const).map(({ value, label, locale }) => (
              <button
                key={value}
                type="button"
                lang={locale}
                aria-pressed={lang === value}
                className="flex min-h-7 max-sm:min-h-10 w-full cursor-pointer items-center justify-between gap-3 rounded-md px-2 hover:bg-accent focus-visible:bg-accent"
                onClick={() => {
                  if (lang !== value) {
                    keepEmail()
                    setLang(value)
                  }
                  trigger.current?.focus()
                  setOpenMode(null)
                }}
              >
                {label}
                {lang === value && <Check className="size-3.5 text-info" aria-hidden="true" />}
              </button>
            ))}
          </div>
        </Popover.Content>
      </Popover.Root>
    </div>
  )
}

function AuthShell({ children }: { children: ReactNode }) {
  return (
    <main className="auth-size-a flex min-h-svh flex-col items-center justify-center bg-sidebar px-5 pt-[max(40px,6vh)] pb-[max(80px,12vh)]">
      <div className="flex w-full min-w-0 max-w-[440px] flex-col gap-6">
        <a href="/" aria-label="Stevin" className="self-center text-foreground">
          <StevinLogo className="h-[30px] w-auto" />
        </a>
        {children}
        <footer className="flex items-center justify-center gap-x-1.5 gap-y-2 text-center text-sm leading-5 text-muted-foreground max-[380px]:flex-col">
          <p className="flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 [&_a]:text-info [&_a]:underline [&_a]:decoration-info/35 [&_a]:underline-offset-4 [&_a:hover]:decoration-info">
            <a className="relative inline-flex min-h-6 items-center gap-0.5 whitespace-nowrap max-sm:after:absolute max-sm:after:top-1/2 max-sm:after:left-1/2 max-sm:after:-translate-x-1/2 max-sm:after:-translate-y-1/2 max-sm:after:h-[max(100%,2.5rem)] max-sm:after:w-[max(100%,2.5rem)] max-sm:after:content-['']" href={marketingUrl("/signin")}>{tr("切换工作区")}<ArrowUpRight className="size-3.5" aria-hidden="true" /></a>
            <span aria-hidden="true" className="opacity-65">·</span>
            <a className="relative inline-flex min-h-6 items-center gap-0.5 whitespace-nowrap max-sm:after:absolute max-sm:after:top-1/2 max-sm:after:left-1/2 max-sm:after:-translate-x-1/2 max-sm:after:-translate-y-1/2 max-sm:after:h-[max(100%,2.5rem)] max-sm:after:w-[max(100%,2.5rem)] max-sm:after:content-['']" href={marketingUrl("/get-started")}>{tr("创建工作区")}<ArrowUpRight className="size-3.5" aria-hidden="true" /></a>
          </p>
          <span aria-hidden="true" className="opacity-65 max-[380px]:hidden">·</span>
          <AuthLanguageMenu />
        </footer>
      </div>
    </main>
  )
}

function LoginHeading() {
  const raw = isLiveAuth ? window.location.hostname.split(".")[0] : DEMO_WORKSPACE_ADDR
  const name = raw.trim().split(/[-_]+/).filter(Boolean).map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(" ") || raw
  return (
    // 登录 Kuei, as Slack's "Sign in to Acme": title-case the host's first label.
    <h1 className="text-xl leading-7 font-medium [overflow-wrap:anywhere]">{tr("登录 {0}", [name])}</h1>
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

export function LoginPage(props: { providers?: readonly SsoProvider[] } = {}) {
  if (isLiveAuth && new URLSearchParams(window.location.search).get("slack_email") === "1") {
    return <SlackEmailVerification {...props} />
  }
  return <StandardLoginPage {...props} />
}

function SlackEmailVerification(props: { providers?: readonly SsoProvider[] }) {
  const [code, setCode] = useState("")
  // After a resend the button waits a minute, as it does on the sign-in code step.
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
  const [error, setError] = useState("")
  const [busy, setBusy] = useState<"" | "verify" | "send">("")
  const options = useQuery({
    queryKey: ["slack-email-flow"],
    queryFn: () => api<LoginOptions>("/api/login-options?slack_email=1", { redirectOn401: false }),
    retry: false,
  })
  const flow_id = options.data?.slack_email_flow
  const submit = async (action: "verify" | "start", value = code) => {
    if (!flow_id || busy || (action === "start" && resendSeconds > 0)) return
    setError("")
    if (action === "verify" && !/^[0-9]{6}$/.test(value)) {
      setError(tr("验证码无效或已过期。"))
      return
    }
    setBusy(action === "verify" ? "verify" : "send")
    try {
      const result = await api<{ next?: string }>(`/auth/sso/slack/email/${action}`, {
        method: "POST", body: action === "verify" ? { flow_id, code: value } : { flow_id },
        redirectOn401: false,
      })
      if (action === "verify") window.location.assign(sanitizeNext(result.next ?? null))
      else { setCode(""); setResendSeconds(60); setResendUntil(Date.now() + 60_000) }
    } catch (err) {
      setError(tr(err instanceof ApiError && err.status === 409 ? "这个登录链接已过期或已用过，请重新登录。"
        : err instanceof ApiError && err.status === 401 ? "验证码无效或已过期。"
          : "网络错误，请重试。"))
    } finally {
      setBusy("")
    }
  }
  // A link that is spent, or that could not be read, leaves nothing to verify: the sign-in page
  // itself, with the note it shows for any spent link, so signing in again is one step away.
  if (!options.isPending && !flow_id) return <StandardLoginPage {...props} notice={options.isError ? "网络错误，请重试。" : SSO_ERRORS.sso_expired} />
  // The same card as the sign-in code step: six slots, the code sent off once it is whole.
  return (
    <AuthShell>
      <Card className="bg-background py-[22px]">
        <CardContent className="flex flex-col gap-5 px-[26px]">
          <div className="flex flex-col gap-1">
            <h1 className="text-xl leading-7 font-medium">{tr("验证邮箱并关联 Slack")}</h1>
            {flow_id && <p id="slack-code-hint" className="text-sm text-muted-foreground">{tr("输入我们发送到你 Slack 账号邮箱的 6 位验证码。验证后会自动关联你的 Slack 账号。")}</p>}
          </div>
          {options.isPending ? <Spinner /> : flow_id ? (
            <form noValidate onSubmit={(event) => { event.preventDefault(); void submit("verify") }}>
              <FieldGroup className="gap-4">
                <Field>
                  <FieldLabel htmlFor="slack-email-code">{tr("验证码")}</FieldLabel>
                  <InputOTP id="slack-email-code" maxLength={6} pattern={REGEXP_ONLY_DIGITS} inputMode="numeric" autoComplete="one-time-code" autoFocus required value={code} onChange={(value) => {
                    setCode(value)
                    if (value.length === 6) void submit("verify", value)
                  }} disabled={!!busy} aria-invalid={!!error} aria-describedby={"slack-code-hint" + (error ? " slack-code-error" : "")} containerClassName="w-full">
                    <InputOTPGroup className="w-full">
                      {Array.from({ length: 6 }, (_, index) => <InputOTPSlot key={index} index={index} aria-invalid={!!error} className="h-10 min-w-0 flex-1 text-base" />)}
                    </InputOTPGroup>
                  </InputOTP>
                  {error && <FieldError id="slack-code-error">{error}</FieldError>}
                </Field>
                <Button type="submit" className="h-9 w-full" disabled={code.length < 6 || !!busy}>{busy === "verify" && <Spinner aria-hidden="true" />}{busy === "verify" ? tr("验证中…") : tr("验证")}</Button>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {resendSeconds > 0
                    ? <span className="px-3 text-sm leading-5 text-muted-foreground tabular-nums" aria-live="polite">{tr("{0} 后可重新发送", [`${Math.floor(resendSeconds / 60)}:${String(resendSeconds % 60).padStart(2, "0")}`])}</span>
                    : <Button type="button" variant="ghost" size="sm" className="text-sm leading-5" disabled={!!busy} onClick={() => void submit("start")}>{busy === "send" ? tr("发送中…") : tr("重新发送")}</Button>}
                  <Button asChild variant="ghost" size="sm" className="text-sm leading-5"><a href="/login">{tr("返回登录")}</a></Button>
                </div>
              </FieldGroup>
            </form>
          ) : null}
        </CardContent>
      </Card>
    </AuthShell>
  )
}

function StandardLoginPage({ providers: given, notice }: { providers?: readonly SsoProvider[]; notice?: string }) {
  const live = useLiveProviders()
  const providers = given ? byOrder(given) : live ?? DEFAULT_PROVIDERS
  const params = new URLSearchParams(window.location.search)
  const next = sanitizeNext(params.get("next"))
  const errorCode = params.get("error") || ""
  const ssoError = notice ?? (Object.hasOwn(SSO_ERRORS, errorCode) ? SSO_ERRORS[errorCode] : errorCode ? "登录没有完成，请重试。" : undefined)

  // An error code nobody wrote copy for still tells the user the sign-in failed, and the
  // code goes to the console so a new or renamed one is visible instead of silent.
  useEffect(() => {
    if (errorCode && !Object.hasOwn(SSO_ERRORS, errorCode)) console.error(`[auth] unknown SSO error code: ${errorCode}`)
  }, [errorCode])
  const [email, setEmail] = useState(() => params.get("email") || keptEmail())
  const [invited, setInvited] = useState(() => Boolean(params.get("email")))
  const [step, setStep] = useState<LoginStep>(params.get("email") ? "password" : "email")
  const [method, setMethod] = useState<LoginMethod>("password")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [sentEmail, setSentEmail] = useState("")
  const [code, setCode] = useState("")
  const [resent, setResent] = useState(false)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState<"login" | "send" | "verify" | null>(null)
  const [resendUntil, setResendUntil] = useState(0)
  const [resendSeconds, setResendSeconds] = useState(0)
  const requestPending = useRef(false)
  const hasVerificationEntry = useRef(false)
  const navigationRevision = useRef(0)

  useEffect(() => {
    const loginPath = location.pathname
    function onPopState() {
      navigationRevision.current++
      if (location.pathname !== loginPath) return
      const invitedParam = new URLSearchParams(location.search).get("email")
      const verifying = invitedParam || (hasVerificationEntry.current && history.state?.stevinLoginVerify)
      setInvited(Boolean(invitedParam))
      setStep(verifying ? "password" : "email")
      setMethod("password")
      setPassword("")
      setShowPassword(false)
      setCode("")
      setResent(false)
      setError("")
    }
    window.addEventListener("popstate", onPopState)
    const revisionRef = navigationRevision
    return () => {
      revisionRef.current++
      window.removeEventListener("popstate", onPopState)
    }
  }, [])

  useEffect(() => {
    if (!resendUntil) return
    const timer = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((resendUntil - Date.now()) / 1000))
      setResendSeconds(remaining)
      if (!remaining) window.clearInterval(timer)
    }, 250)
    return () => window.clearInterval(timer)
  }, [resendUntil])

  function continueWithEmail() {
    // Both password and code belong to this entry. Back returns to the editable email.
    // Store only the step marker in history, never the email, password or code.
    history.pushState({ stevinLoginVerify: true }, "")
    hasVerificationEntry.current = true
    setStep("password")
    setError("")
  }

  function editEmail() {
    if (hasVerificationEntry.current && history.state?.stevinLoginVerify) {
      history.back()
      return
    }
    // An invitation opens directly at verification and has no email entry to go back to.
    const url = new URL(location.href)
    url.searchParams.delete("email")
    history.replaceState(history.state, "", url)
    setInvited(false)
    setStep("email")
    setMethod("password")
    setPassword("")
    setShowPassword(false)
    setCode("")
    setResent(false)
    setError("")
  }

  function returnToPassword() {
    setStep("password")
    setMethod("password")
    setCode("")
    setResent(false)
    setError("")
  }

  async function loginWithPassword() {
    if (requestPending.current) return
    requestPending.current = true
    const revision = navigationRevision.current
    setError("")
    setBusy("login")
    try {
      const response = await passwordLogin({ email: email.trim(), password })
      if (revision === navigationRevision.current) completeSignIn(response, next)
    } catch (err) {
      if (revision !== navigationRevision.current) return
      setError(tr(err instanceof AuthApiError && err.status === 401 ? "邮箱或密码不正确。" : err instanceof AuthApiError && err.status === 429 ? "尝试次数过多，请稍后再试。" : "网络错误，请重试。"))
    } finally {
      requestPending.current = false
      setBusy(null)
    }
  }

  async function sendCode(resend = false) {
    if (requestPending.current || (resend && resendSeconds > 0)) return
    requestPending.current = true
    const revision = navigationRevision.current
    const address = (resend ? sentEmail : email).trim()
    setError("")
    setResent(false)
    setBusy("send")
    try {
      await sendEmailCode({ email: address })
      if (revision !== navigationRevision.current) return
      setSentEmail(address)
      setCode("")
      setResent(resend)
      setStep("code")
      setResendSeconds(60)
      setResendUntil(Date.now() + 60_000)
    } catch {
      if (revision === navigationRevision.current) setError(tr("网络错误，请重试。"))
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
    const revision = navigationRevision.current
    setBusy("verify")
    try {
      const response = await verifyEmailCode({ email: sentEmail, code: value })
      if (revision === navigationRevision.current) completeSignIn(response, next)
    } catch (err) {
      if (revision !== navigationRevision.current) return
      setError(tr(err instanceof AuthApiError && err.status === 401 ? "验证码无效或已过期。" : "网络错误，请重试。"))
    } finally {
      requestPending.current = false
      setBusy(null)
    }
  }

  const providerLabels = { feishu: tr("使用飞书登录"), lark: tr("使用 Lark 登录"), google: tr("使用 Google 登录"), slack: tr("使用 Slack 登录") }
  // The address read back on the later steps: a bordered row with its initials, 更改 at the right.
  const address = (step === "code" ? sentEmail : email).trim()
  const emailLine = (
    <div className="flex h-12 items-center gap-3 rounded-xl border px-3 text-sm">
      <Avatar className="size-6 shrink-0"><AvatarFallback className="text-[11px] font-medium">{address.slice(0, 1).toUpperCase()}</AvatarFallback></Avatar>
      <span className="min-w-0 flex-1 truncate" title={address}>{address}</span>
      <Button type="button" variant="link" size="sm" className="h-auto shrink-0 p-0 text-sm font-normal text-muted-foreground hover:text-foreground" disabled={!!busy} onClick={editEmail}>{tr("更改")}</Button>
    </div>
  )
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
  const mmss = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`
  return (
    <AuthShell>
      <Card className="bg-background py-[22px]">
        <CardContent className="flex flex-col gap-5 px-[26px]">
          {step === "email" && <>
            <LoginHeading />
            <form noValidate onSubmit={(event) => { event.preventDefault(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setError(email.trim() ? tr("请输入有效的邮箱地址") : tr("请输入邮箱")); return } continueWithEmail() }}>
              <FieldGroup className="gap-4">
                <Field>
                  <FieldLabel htmlFor="email">{tr("邮箱")}</FieldLabel>
                  <Input className="h-9 text-sm" id="email" type="email" autoComplete="username" placeholder="name@example.com" autoFocus value={email} onChange={(event) => { setEmail(event.target.value); setError("") }} aria-invalid={!!error || undefined} aria-describedby={error ? "email-error" : undefined} />
                  {error && <FieldError id="email-error">{error}</FieldError>}
                </Field>
                <Button type="submit" className="h-9 w-full" disabled={!validEmail}>{tr("继续|登录")}</Button>
              </FieldGroup>
            </form>
            {/* Drawn as the console's own failure notes are (the Live page's): tinted, with the sign. */}
            {ssoError && <Alert variant="destructive" className="border-destructive/30 bg-destructive/5 px-3 py-2.5 dark:bg-destructive/10"><TriangleAlert /><AlertDescription>{tr(ssoError)}</AlertDescription></Alert>}
            {providers.length > 0 && <>
              <FieldSeparator className="*:data-[slot=field-separator-content]:bg-background">{tr("或")}</FieldSeparator>
              <div className="flex flex-col gap-2.5">
                {providers.map((provider) => (
                  <Button key={provider.brand} type="button" variant="outline" className="h-9 w-full" onClick={() => {
                    if (isLiveAuth) window.location.assign(ssoStartUrl(provider.provider, next))
                    else toast(tr("正在跳转到 {0}…", [PROVIDER_NAMES[provider.brand]]))
                  }}>
                    <img src={PROVIDER_ART[provider.brand]} width="16" height="16" className="size-4" alt="" />
                    {providerLabels[provider.brand]}
                  </Button>
                ))}
              </div>
            </>}
          </>}
          {step === "password" && <>
            <LoginHeading />
            {emailLine}
            {/* Invited users have no password yet, so only email code sign-in is shown. */}
            {!invited && (
              <Tabs value={method} onValueChange={(value) => { if (value === "password" || value === "code") { setMethod(value); setError("") } }}>
                <TabsList aria-label={tr("登录方式")} className="w-full">
                  <TabsTrigger value="password" aria-controls={undefined} className="flex-1" disabled={!!busy}>{tr("密码")}</TabsTrigger>
                  <TabsTrigger value="code" aria-controls={undefined} className="flex-1" disabled={!!busy}>{tr("邮箱验证码")}</TabsTrigger>
                </TabsList>
              </Tabs>
            )}
            {invited || method === "code" ? (
              <form key="code" onSubmit={(event) => { event.preventDefault(); void sendCode() }}>
                <FieldGroup className="gap-4">
                  <Field>
                    <FieldDescription id="send-code-hint" className="text-xs text-pretty">
                      {tr("6 位验证码会发送到这个邮箱，10 分钟内有效。")}
                    </FieldDescription>
                    {error && <FieldError>{error}</FieldError>}
                  </Field>
                  <Button type="submit" className="h-9 w-full" aria-describedby="send-code-hint" autoFocus disabled={!!busy}>{busy === "send" && <Spinner aria-hidden="true" />}{busy === "send" ? tr("发送中…") : tr("发送验证码")}</Button>
                </FieldGroup>
              </form>
            ) : (
            <form key="password" noValidate onSubmit={(event) => { event.preventDefault(); if (!password) { setError(tr("请输入密码")); return } void loginWithPassword() }}>
              <FieldGroup className="gap-4">
                <Field>
                  <div className="flex items-center justify-between gap-2">
                    <FieldLabel htmlFor="password">{tr("密码")}</FieldLabel>
                    <Button type="button" variant="link" size="sm" className="h-auto p-0 text-xs font-normal text-muted-foreground hover:text-foreground" disabled={!!busy} onClick={() => void sendCode()}>{busy === "send" ? tr("发送中…") : tr("忘记密码？")}</Button>
                  </div>
                  {/* The same Input as 邮箱 (so the two boxes match), the eye laid over its right end. */}
                  <div className="relative">
                    <Input className="h-9 pr-10 text-sm" id="password" type={showPassword ? "text" : "password"} autoComplete="current-password" autoFocus value={password} onChange={(event) => { setPassword(event.target.value); setError("") }} disabled={!!busy} aria-invalid={!!error} aria-describedby={error ? "password-error" : undefined} />
                    <Button type="button" variant="ghost" size="icon-sm" className="absolute inset-y-0 right-1 my-auto text-muted-foreground hover:bg-transparent hover:text-foreground active:translate-y-0! aria-pressed:text-foreground dark:hover:bg-transparent" aria-label={showPassword ? tr("隐藏密码") : tr("显示密码")} aria-pressed={showPassword} disabled={!!busy} onClick={() => setShowPassword((on) => !on)}>{showPassword ? <EyeOff /> : <Eye />}</Button>
                  </div>
                  {error && <FieldError id="password-error">{error}</FieldError>}
                </Field>
                <Button type="submit" className="h-9 w-full" disabled={!password || !!busy}>{busy === "login" && <Spinner aria-hidden="true" />}{busy === "login" ? tr("登录中…") : tr("登录")}</Button>
              </FieldGroup>
            </form>
            )}
          </>}
          {step === "code" && <>
            <h1 className="text-xl leading-7 font-medium">{tr("查收邮箱")}</h1>
            {emailLine}
            <form noValidate onSubmit={(event) => { event.preventDefault(); void verifyCode(code) }}>
              <FieldGroup className="gap-4">
                <Field>
                  <FieldLabel htmlFor="code">{tr("验证码")}</FieldLabel>
                  <InputOTP id="code" maxLength={6} pattern={REGEXP_ONLY_DIGITS} inputMode="numeric" autoComplete="one-time-code" autoFocus required value={code} onChange={(value) => {
                    setCode(value)
                    setResent(false)
                    if (value.length === 6) void verifyCode(value)
                  }} disabled={!!busy} aria-invalid={!!error} aria-describedby={"code-hint" + (error ? " code-error" : "") + (isLiveAuth ? "" : " code-demo")} containerClassName="w-full">
                    <InputOTPGroup className="w-full">
                      {Array.from({ length: 6 }, (_, index) => <InputOTPSlot key={index} index={index} aria-invalid={!!error} className="h-10 min-w-0 flex-1 text-base" />)}
                    </InputOTPGroup>
                  </InputOTP>
                  {error && <FieldError id="code-error">{error}</FieldError>}
                  <div className="space-y-1">
                    <FieldDescription id="code-hint" className="text-xs text-pretty">
                      {tr("输入我们发送的 6 位验证码，10 分钟内有效。")}
                    </FieldDescription>
                    {resent && <FieldDescription className="text-xs text-foreground" aria-live="polite">{tr("验证码已重新发送。")}</FieldDescription>}
                    {!isLiveAuth && <FieldDescription id="code-demo" className="text-xs">{tr("演示模式：除 000000 外，任意 6 位数字都可以。")}</FieldDescription>}
                  </div>
                </Field>
                <Button type="submit" className="h-9 w-full" disabled={code.length < 6 || !!busy}>{busy === "verify" && <Spinner aria-hidden="true" />}{busy === "verify" ? tr("验证中…") : tr("验证")}</Button>
              </FieldGroup>
            </form>
          </>}
          {step === "code" && (
            <div className="flex flex-wrap items-center gap-x-2">
              {!invited && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-muted-foreground"
                  disabled={!!busy}
                  onClick={returnToPassword}
                >
                  <ArrowLeft aria-hidden="true" />
                  {tr("改用密码登录")}
                </Button>
              )}
              {resendSeconds > 0 ? (
                <span className="ml-auto text-right text-sm leading-5 text-muted-foreground tabular-nums" aria-live="polite">
                  {tr("{0} 后可重新发送", [mmss(resendSeconds)])}
                </span>
              ) : (
                <Button type="button" variant="ghost" size="sm" className="ml-auto" disabled={!!busy} onClick={() => void sendCode(true)}>
                  {busy === "send" ? tr("发送中…") : tr("重新发送")}
                </Button>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </AuthShell>
  )
}
