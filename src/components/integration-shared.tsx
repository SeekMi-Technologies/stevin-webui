// What the plugin pages share: core's plugins in the reader's language, their fields and logos.
import { Code, Globe, Package, type LucideIcon } from "lucide-react"
import { lang, tr } from "@/i18n"
import { type Provider } from "@/lib/integrations"
import slackLogo from "@/assets/providers/slack.png"

// LiveIntegrationList / LiveIntegration only poll while a connect, publish, or SSO flow is pending.
export const LIST_SEPARATOR = lang === "zh" ? "、" : ", "
export const SHORT: Record<string, string> = {
  feishu: "在飞书里和 Stevin 对话、交办工作",
  lark: "在 Lark 里和 Stevin 对话、交办工作",
  slack: "在 Slack 里和 Stevin 对话、交办工作",
  whatsapp: "在 WhatsApp 里和 Stevin 对话",
  github: "处理 issue 和 PR，查阅仓库内容",
}
export const logoSrc = (p: Provider) => p.id === "slack" ? slackLogo : p.logo
export const slackPendingSummary = (detail: string | null): string | null => {
  const match = detail?.match(/^(.+) started this Slack authorization at (\d{2}):(\d{2}) UTC\.$/)
  if (!match) return null
  const startedBy = match[1] === "An Owner" ? tr("一位所有者") : match[1]
  const date = new Date()
  date.setUTCHours(Number(match[2]), Number(match[3]), 0, 0)
  const time = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(date)
  return tr("{0} 在 {1} 发起了这次授权。", [startedBy, time])
}
export const blockedReasonFor = (p: Provider): string => p.blocked_by
  ? tr("已接入 {0}，{1} 与 {0} 不可同时启用。请先断开 {0} 再添加。", [p.blocked_by, p.title])
  : ""

// Field names core's forms use, and what goes in them.
const FIELD: Record<string, { label: string; placeholder?: string; secret?: boolean }> = {
  app_id: { label: "App ID", placeholder: "cli_…" },
  app_secret: { label: "App Secret", placeholder: tr("来自开发者后台（永不离开服务器）"), secret: true },
  host: { label: tr("Host 地址") },
  public_key: { label: "Public key", placeholder: "pk-lf-…" },
  secret_key: { label: "Secret key", placeholder: tr("sk-lf-…（永不离开服务器）"), secret: true },
  url_allow_hosts: { label: tr("允许抓取的主机"), placeholder: tr("r2.cloudflarestorage.com、github.com，或填 * 表示任意 https 主机") },
  pkg_allow_names: { label: tr("无需审批即可安装的包"), placeholder: tr("pandas、openpyxl、tabulate —— 只写包名；留空则每次安装都需要审批") },
}
export const fieldOf = (key: string) => FIELD[key] ?? { label: key, secret: key.includes("secret") }
export const INFO_LABEL: Record<string, string> = { workspace: tr("Slack 工作区"), app_id: "App ID", host: "Host", mcp_server_id: "Server ID", public_key: "Public key", phone: tr("号码"), installation_id: tr("安装 ID"), repo_count: tr("仓库数"), repository_selection: tr("仓库范围"), installed_by: tr("安装人") }
export const INFO_VALUE: Record<string, Record<string, string>> = { repository_selection: { all: tr("全部仓库"), selected: tr("指定仓库") } }
export const BUILTIN_ICON: Record<string, LucideIcon> = { code_exec: Code, code_packages: Package, stevin_tools: Globe }
export const logoFallback = (p: Provider) => {
  const Icon = BUILTIN_ICON[p.id]
  return Icon ? <Icon /> : p.title.slice(0, 1)
}

// What kind of thing a plugin is: a place people talk to Stevin, tools it can call, or something
// built in.
export function kindOf(p: Provider): string {
  if (p.id in BUILTIN_ICON) return tr("内置")
  return p.kind === "channel" ? tr("聊天渠道") : p.kind === "toolkit" ? tr("工具") : ""
}
export const BUILTIN_SHORT: Record<string, string> = {
  code_exec: "运行 Python 代码处理数据与计算",
  code_packages: "在代码沙箱中安装 Python 软件包",
  stevin_tools: "搜索公开网页与读取网页内容",
}
