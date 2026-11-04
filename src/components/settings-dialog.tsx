// 设置, as Claude's Settings: a dialog over the page, not a page of its own. Its title and ✕ in a
// bar across the top; on the left a search and the sections in groups (a hairline between
// groups), on the right the chosen section, scrolling on its own. A section is a heading and
// its rows (label and a line on the left, the control on the right, a hairline between rows),
// no cards. Changes save as you make them (a toast says so), as Claude's do.
//
// Opened by the user menu, ⌘K, or `openSettings(section)`; an old #account link opens it too.
import * as React from "react"
import { Building2, CreditCard, LogOut, Mic, MessageSquare, Palette, Search, Sparkles, User, X } from "lucide-react"
import { toast } from "sonner"

import { MenuSelect } from "@/components/menu-select"
import { SETTING_CONTROL, SETTING_ROWS, SettingRow } from "@/components/settings"
import { StatusBadge } from "@/components/status"
import { useTheme } from "@/components/theme-provider"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { FieldGroup } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import { Switch } from "@/components/ui/switch"
import { cn } from "@/lib/utils"
import { lang, setLang, tr, type Lang } from "@/i18n"
import { UsagePage } from "@/pages/usage"

type SectionId = "account" | "workspace" | "billing" | "appearance" | "models" | "identities" | "voice"
const GROUPS: { id: SectionId; label: string; icon: typeof User }[][] = [
  [{ id: "account", label: tr("账户"), icon: User }, { id: "workspace", label: tr("工作区"), icon: Building2 }, { id: "billing", label: tr("套餐与用量"), icon: CreditCard }],
  [
    { id: "appearance", label: tr("外观"), icon: Palette },
    { id: "models", label: tr("默认模型"), icon: Sparkles },
    { id: "identities", label: tr("聊天身份"), icon: MessageSquare },
    { id: "voice", label: tr("语音"), icon: Mic },
  ],
]

const MODELS = ["gpt-5.1", "gpt-5.1-mini", "claude-sonnet-4.5", "deepseek-v3.2"]
const MODEL_ROLES = [
  { id: "front", label: tr("前台对话模型"), desc: tr("飞书和实时对话里直接回你的那个"), v: "gpt-5.1-mini" },
  { id: "task", label: tr("后台任务模型"), desc: tr("新建任务和审批后的执行"), v: "gpt-5.1" },
  { id: "auto", label: tr("自动化模型"), desc: tr("到点或收到事件触发的运行"), v: "gpt-5.1" },
]
const IDENTITIES = [
  { ch: tr("飞书"), id: "ou_7f3a…c21e", linked: true },
  { ch: "WhatsApp", id: "+86 138 **** 2046", linked: true },
  { ch: "Lark", id: tr("尚未关联"), linked: false },
]
const saved = () => toast(tr("已保存"))

export const openSettings = (section: SectionId = "account") => window.dispatchEvent(new CustomEvent("hl:settings", { detail: section }))

export function SettingsDialog() {
  const [open, setOpen] = React.useState(false)
  const [section, setSection] = React.useState<SectionId>("account")
  const [q, setQ] = React.useState("")
  React.useEffect(() => {
    const on = (e: Event) => { setSection(((e as CustomEvent).detail as SectionId) ?? "account"); setQ(""); setOpen(true) }
    const off = () => setOpen(false)
    window.addEventListener("hl:settings", on)
    window.addEventListener("hl:settings-close", off)
    return () => { window.removeEventListener("hl:settings", on); window.removeEventListener("hl:settings-close", off) }
  }, [])
  const groups = GROUPS.map((g) => g.filter((s) => s.label.toLowerCase().includes(q.trim().toLowerCase()))).filter((g) => g.length)
  const current = GROUPS.flat().find((s) => s.id === section)!

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent showCloseButton={false} onOpenAutoFocus={(e) => e.preventDefault()}
        className="flex h-[min(52rem,calc(100svh-2rem))] w-[calc(100%-2rem)] max-w-5xl! flex-col gap-0 overflow-hidden p-0 max-sm:h-svh max-sm:w-full max-sm:max-w-full! max-sm:rounded-none">
        <div className="flex h-14 shrink-0 items-center justify-between border-b px-6">
          <DialogTitle className="text-base font-medium">{tr("设置")}</DialogTitle>
          <DialogDescription className="sr-only">{tr("你的账户、外观、模型和语音")}</DialogDescription>
          <DialogClose asChild><Button variant="ghost" size="icon" aria-label={tr("关闭")}><X /></Button></DialogClose>
        </div>
        <div className="flex min-h-0 flex-1 max-md:flex-col">
          {/* The sections: a column at the left; on a phone a row that scrolls sideways. */}
          <nav aria-label={tr("设置")} className="flex shrink-0 flex-col gap-3 border-r p-4 md:w-64 max-md:border-r-0 max-md:border-b max-md:p-2">
            <InputGroup className="max-md:hidden">
              <InputGroupAddon><Search /></InputGroupAddon>
              <InputGroupInput value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("搜索")} aria-label={tr("搜索设置")} />
            </InputGroup>
            <div className="flex flex-col gap-3 max-md:flex-row max-md:gap-1 max-md:overflow-x-auto max-md:[scrollbar-width:none]">
              {groups.map((g, i) => (
                <React.Fragment key={i}>
                  {i > 0 && <Separator className="mx-3 w-auto! max-md:hidden" />}
                  <div className="flex flex-col gap-0.5 max-md:flex-row">
                    {g.map((s) => (
                      <Button key={s.id} variant="ghost" aria-current={section === s.id ? "page" : undefined} onClick={() => setSection(s.id)}
                        className={cn("h-9 justify-start gap-3 px-3 font-normal max-md:shrink-0", section === s.id && "bg-accent")}>
                        <s.icon data-icon="inline-start" />{s.label}
                      </Button>
                    ))}
                  </div>
                </React.Fragment>
              ))}
              {!groups.length && <p className="px-3 text-muted-foreground">{tr("没有叫「{0}」的设置。", [q.trim()])}</p>}
            </div>
          </nav>
          <ScrollArea className="min-h-0 flex-1">
            <div className="flex flex-col gap-10 px-8 py-6 max-sm:px-4">
              <h2 className="sr-only">{current.label}</h2>
              <SectionBody id={section} />
            </div>
          </ScrollArea>
        </div>
      </DialogContent>
    </Dialog>
  )
}

// A block of rows under a heading (Profile, Where you're logged in…), an action at its right.
function Block({ title, description, action, children }: { title: string; description?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h3 className="text-base font-medium">{title}</h3>
          {description && <p className="text-xs text-muted-foreground">{description}</p>}
        </div>
        {action}
      </div>
      <FieldGroup className={SETTING_ROWS}>{children}</FieldGroup>
    </section>
  )
}

function SectionBody({ id }: { id: SectionId }) {
  const { theme, setTheme } = useTheme()
  const [models, setModels] = React.useState<Record<string, string>>(() => Object.fromEntries(MODEL_ROLES.map((m) => [m.id, m.v])))
  const [mic, setMic] = React.useState("default")

  // Only what the console can back: what you gave at sign-up (your name, work email, password;
  // the organisation and its address under 工作区), your role and sign-ins, signing out here.
  if (id === "account") return <>
    <Block title={tr("个人资料")} action={<Button onClick={saved}>{tr("保存")}</Button>}>
      <SettingRow inline label={tr("头像")}>
        <Avatar className="size-10"><AvatarFallback>{tr("陈")}</AvatarFallback></Avatar>
      </SettingRow>
      <SettingRow label={tr("你的名字")} htmlFor="s-name">
        <Input id="s-name" defaultValue={tr("陈思远")} autoComplete="name" required className={SETTING_CONTROL} />
      </SettingRow>
      {([
        [tr("角色"), <Badge key="r" variant="secondary">{tr("所有者")}</Badge>],
        [tr("加入于"), tr("2026年3月12日")],
        [tr("上次登录"), tr("今天 09:14 · Chrome")],
      ] as [string, React.ReactNode][]).map(([k, v]) => (
        <SettingRow key={k} inline label={k}><span className="text-muted-foreground">{v}</span></SettingRow>
      ))}
    </Block>
    <Block title={tr("登录凭据")} action={<Button onClick={saved}>{tr("保存")}</Button>}>
      <SettingRow label={tr("工作邮箱")} htmlFor="s-email">
        <Input id="s-email" type="email" defaultValue="siyuan.chen@seekmi.ai" autoComplete="email" className={SETTING_CONTROL} />
      </SettingRow>
      <SettingRow label={tr("新密码")} htmlFor="s-pw" description={tr("改了之后，所有设备上的会话都会退出，需要重新登录。")}>
        <Input id="s-pw" type="password" placeholder={tr("留空则保持不变")} autoComplete="new-password" className={SETTING_CONTROL} />
      </SettingRow>
    </Block>
    <Block title={tr("退出登录")} description={tr("只退出这台设备。改密码会让所有设备一起退出。")}>
      <SettingRow inline label={tr("在这台设备上退出")}>
        <Button variant="outline" onClick={() => { location.hash = "login" }}><LogOut data-icon="inline-start" />{tr("退出登录")}</Button>
      </SettingRow>
    </Block>
  </>

  if (id === "workspace") return <WorkspaceSection />

  // The same as the 用量 page outside, the very component.
  if (id === "billing") return <UsagePage />

  if (id === "appearance") return (
    <Block title={tr("外观")} description={tr("只影响这台设备上的浏览器。")}>
      <SettingRow label={tr("主题")} htmlFor="s-theme">
        <MenuSelect id="s-theme" value={theme} onValueChange={(v) => setTheme(v as typeof theme)} label={tr("主题")} className={SETTING_CONTROL}
          options={[{ value: "light", label: tr("浅色") }, { value: "dark", label: tr("深色") }, { value: "system", label: tr("跟随系统") }]} />
      </SettingRow>
      <SettingRow label={tr("语言")} htmlFor="s-lang">
        <MenuSelect id="s-lang" value={lang} onValueChange={(v) => setLang(v as Lang)} label={tr("语言")} className={SETTING_CONTROL}
          options={[{ value: "zh", label: "中文" }, { value: "en", label: "English" }]} />
      </SettingRow>
    </Block>
  )

  if (id === "models") return (
    <Block title={tr("默认模型")} description={tr("对整个工作区生效。")}>
      {MODEL_ROLES.map((m) => (
        <SettingRow key={m.id} label={m.label} description={m.desc}>
          <MenuSelect value={models[m.id]} onValueChange={(v) => { setModels((all) => ({ ...all, [m.id]: v })); toast(tr("默认模型已保存")) }} label={m.label} className={SETTING_CONTROL}
            options={MODELS.map((x) => ({ value: x, label: x }))} />
        </SettingRow>
      ))}
    </Block>
  )

  if (id === "identities") return (
    <Block title={tr("聊天身份")} description={tr("Stevin 在聊天里靠这些认出你。")}>
      {IDENTITIES.map((x) => (
        <SettingRow key={x.ch} inline label={x.ch} description={<span className="font-mono">{x.id}</span>}>
          {x.linked ? <StatusBadge tone="ok">{tr("已关联")}</StatusBadge> : <>
            <StatusBadge tone="idle">{tr("未关联")}</StatusBadge>
            <Button variant="outline" onClick={() => toast(tr("在 {0} 里打开 Stevin 发一句话，就会关联上", [x.ch]))}>{tr("关联")}</Button>
          </>}
        </SettingRow>
      ))}
    </Block>
  )

  if (id === "voice") return (
    <Block title={tr("语音")} description={tr("只保存在这台设备的浏览器里。")}>
      <SettingRow label={tr("麦克风")} description={tr("允许使用麦克风后才能看到设备名称。")}>
        <MenuSelect value={mic} onValueChange={setMic} label={tr("麦克风")} className={SETTING_CONTROL} options={[{ value: "default", label: tr("系统默认") }]} />
      </SettingRow>
      <SettingRow inline label={tr("麦克风权限")} description={tr("开始对话时浏览器会询问，也可以现在先允许。")}>
        <StatusBadge tone="warn">{tr("还没允许")}</StatusBadge>
        <Button variant="outline">{tr("允许")}</Button>
      </SettingRow>
      <SettingRow inline label={tr("你开口时压低 Stevin 的声音")} htmlFor="s-duck" description={tr("在本机立刻降低音量，不等服务器判断你是否在打断。")}>
        <Switch id="s-duck" defaultChecked onCheckedChange={saved} />
      </SettingRow>
    </Block>
  )

  return null
}

// 工作区: the organisation's name and its address, as sign-up asked for them. The address is
// lowercase letters and digits starting with a letter; a wrong one is said under the field and
// 保存 waits for it.
const ADDRESS = /^[a-z][a-z0-9]*$/
function WorkspaceSection() {
  const [org, setOrg] = React.useState("Kuei")
  const [addr, setAddr] = React.useState("kuei")
  const bad = !ADDRESS.test(addr)
  return (
    <Block title={tr("工作区")} description={tr("改名称和地址会对工作区里所有人生效。")} action={<Button disabled={bad || !org.trim()} onClick={saved}>{tr("保存")}</Button>}>
      <SettingRow label={tr("组织名称")} htmlFor="s-org">
        <Input id="s-org" value={org} onChange={(e) => setOrg(e.target.value)} placeholder={tr("例如 Kuei")} autoComplete="organization" aria-invalid={!org.trim() || undefined} className={SETTING_CONTROL} />
      </SettingRow>
      <SettingRow label={tr("工作区地址")} htmlFor="s-addr" description={bad ? <span className="text-destructive">{tr("只能用小写字母和数字，并以字母开头。")}</span> : tr("小写字母和数字，以字母开头。")}>
        <InputGroup className={SETTING_CONTROL}>
          <InputGroupInput id="s-addr" value={addr} onChange={(e) => setAddr(e.target.value)} aria-invalid={bad || undefined} spellCheck={false} />
          <InputGroupAddon align="inline-end" className="border-l pl-2 text-muted-foreground">.stevin.app</InputGroupAddon>
        </InputGroup>
      </SettingRow>
    </Block>
  )
}
