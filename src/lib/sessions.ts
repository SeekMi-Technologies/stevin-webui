// Sessions API client (Hidden_Layer_Internal PR #1171 / OLA-89) and matching demo data.
// Three JSON routes over `session_transcript`, scoped to the signed-in person's own history:
//   GET /api/sessions?before_id&limit
//   GET /api/sessions/{session_id}/messages?before_id&limit
//   GET /api/sessions/search?q&since&limit

import { useQuery } from "@tanstack/react-query"
import { api } from "@/lib/api"
import { lang, tr } from "@/i18n"

export type SessionKind = "dm" | "group" | "task" | "other"

export type SessionSummary = {
  session_id: string
  kind: SessionKind
  title: string
  first_at: string | null
  last_at: string | null
  message_count: number
}

export type SessionListResponse = {
  sessions: SessionSummary[]
  next_before_id: number | null
}

export type SessionReasoning = {
  durationSec: number
  text: string
  streaming?: boolean
}

export type SessionToolStep = {
  label: string
  detail?: string
  icon?: "search" | "doc" | "code" | "globe" | "tool"
  status?: "done" | "running" | "error"
  duration?: string
}

export type SessionSteps = {
  summary: string
  running?: boolean
  items: SessionToolStep[]
}

export type SessionArtifact = {
  title: string
  subtitle: string
  kind?: "doc" | "sheet" | "code"
  preview?: string
}

export type SessionSource = {
  label: string
  title: string
  domain: string
  url: string
}

export type SessionSuggestion = {
  label: string
  prompt: string
  icon?: "sheet" | "doc" | "mail" | "task"
}

export type SessionMessage = {
  id: number
  role: "user" | "assistant" | string
  speaker: string | null
  text: string
  truncated: boolean
  created: string | null
  reasoning?: SessionReasoning
  steps?: SessionSteps
  artifact?: SessionArtifact
  sources?: SessionSource[]
  suggestions?: SessionSuggestion[]
  streaming?: boolean
}

export type SessionMessagesResponse = {
  session_id: string
  messages: SessionMessage[]
  earlier_before_id: number | null
  later_after_id?: number | null
  /** Present on an `around_id` read: false means the page is the newest one instead. */
  around_found?: boolean
}

export type SessionMessagesCursor =
  | { beforeId: number }
  | { afterId: number }
  | { aroundId: number }

export function sessionMessagesQuery(
  cursor: number | SessionMessagesCursor | null | undefined,
  limit: number,
): string {
  const params = new URLSearchParams()
  params.set("limit", String(limit))
  if (typeof cursor === "number") params.set("before_id", String(cursor))
  else if (cursor && "beforeId" in cursor) params.set("before_id", String(cursor.beforeId))
  else if (cursor && "afterId" in cursor) params.set("after_id", String(cursor.afterId))
  else if (cursor && "aroundId" in cursor) params.set("around_id", String(cursor.aroundId))
  return params.toString()
}

export type SessionSearchHit = {
  session_id: string
  message_id: number
  role: "user" | "assistant" | string
  speaker: string | null
  snippet: string
  created: string | null
  matched: number
}

export type SessionSearchResponse = {
  hits: SessionSearchHit[]
}

export type SessionChannel = "slack" | "feishu" | "whatsapp" | "web" | "phone" | "other"

export function parseSessionChannel(sessionId: string): SessionChannel {
  const parts = sessionId.toLowerCase().split(":")
  for (const part of parts) {
    if (part === "slack") return "slack"
    if (part === "feishu" || part === "lark") return "feishu"
    if (part === "whatsapp" || part === "wa") return "whatsapp"
    if (part === "web" || part === "live" || part === "console") return "web"
    if (part === "phone" || part === "voice" || part === "twilio") return "phone"
  }
  return "other"
}

export function sessionKindLabel(kind: SessionKind): string {
  switch (kind) {
    case "dm":
      return tr("私聊")
    case "group":
      return tr("群聊|对话")
    case "task":
      return tr("任务|对话")
    default:
      return tr("其他")
  }
}

export function sessionChannelLabel(channel: SessionChannel): string {
  switch (channel) {
    case "slack":
      return "Slack"
    case "feishu":
      return tr("飞书")
    case "whatsapp":
      return "WhatsApp"
    case "web":
      return tr("网页")
    case "phone":
      return tr("电话")
    default:
      return tr("对话|渠道")
  }
}

// --- Live API calls ---

export function fetchSessions(beforeId?: number | null, limit = 20): Promise<SessionListResponse> {
  const params = new URLSearchParams()
  params.set("limit", String(limit))
  if (beforeId != null) params.set("before_id", String(beforeId))
  return api<SessionListResponse>(`/api/sessions?${params.toString()}`)
}

export function fetchSessionMessages(
  sessionId: string,
  cursor?: number | SessionMessagesCursor | null,
  limit = 50,
): Promise<SessionMessagesResponse> {
  return api<SessionMessagesResponse>(
    `/api/sessions/${encodeURIComponent(sessionId)}/messages?${sessionMessagesQuery(cursor, limit)}`,
  )
}

export function searchSessions(
  q: string,
  since?: string | null,
  limit = 20,
): Promise<SessionSearchResponse> {
  const params = new URLSearchParams()
  params.set("q", q)
  params.set("limit", String(limit))
  if (since) params.set("since", since)
  return api<SessionSearchResponse>(`/api/sessions/search?${params.toString()}`)
}

// --- Demo data (mirrors the exact API response shapes, cursor paging, and search ranking) ---

type DemoSessionRecord = {
  summary: SessionSummary
  last_id: number
  messages: SessionMessage[]
}

const minutesAgo = (mins: number) => new Date(Date.now() - mins * 60_000).toISOString()
const hoursAgo = (hrs: number) => new Date(Date.now() - hrs * 3_600_000).toISOString()
const daysAgo = (days: number, hourOffset = 0) =>
  new Date(Date.now() - days * 86_400_000 - hourOffset * 3_600_000).toISOString()

function t(zh: string, enText: string) {
  return lang === "en" ? enText : zh
}

function buildDemoSessions(): DemoSessionRecord[] {
  const me = t("陈思远", "Siyuan Chen")
  const xiaoyu = t("林晓雨", "Xiaoyu Lin")
  const ming = t("周明", "Ming Zhou")

  const raw: Array<{
    session_id: string
    kind: SessionKind
    messages: Array<{
      role: "user" | "assistant"
      speaker: string | null
      text: string
      created: string
      truncated?: boolean
      reasoning?: SessionReasoning
      steps?: SessionSteps
      artifact?: SessionArtifact
      sources?: SessionSource[]
      suggestions?: SessionSuggestion[]
    }>
  }> = [
    {
      session_id: "dm:kuei:slack:U04SIYUAN",
      kind: "dm",
      messages: [
        {
          role: "user",
          speaker: me,
          text: t(
            "帮我整理一下这周 Q4 客户续约的风险清单，重点看星河科技和云帆数据。",
            "Put together this week's Q4 renewal risk list, focusing on Xinghe Tech and Yunfan Data.",
          ),
          created: minutesAgo(95),
        },
        {
          role: "assistant",
          speaker: null,
          reasoning: {
            durationSec: 4,
            text: t(
              "需要汇总星河科技和云帆数据两家重点客户的 Q4 续约状态。先读取飞书多维表格中的客户续约台账，再核对近两周的通话纪要与资料库中的合规文档版本，确保 ARR 金额、到期日和卡点都准确。",
              "Need to consolidate Q4 renewal risks for Xinghe Tech and Yunfan Data. I'll pull the renewal tracker from Feishu Base, cross-check the last two weeks of call transcripts, and verify the latest security whitepaper version in the Library.",
            ),
          },
          steps: {
            summary: t("已调用 飞书文档、通话纪要，读取 3 条记录", "Used Feishu Docs, Call Transcripts, read 3 items"),
            items: [
              {
                label: t("读取飞书多维表格", "Read Feishu Base"),
                detail: t("Q4 客户续约台账 · 命中星河科技、云帆数据", "Q4 Renewal Tracker · Xinghe Tech, Yunfan Data"),
                icon: "doc",
                status: "done",
                duration: "420ms",
              },
              {
                label: t("同步 CRM 合同归档", "Fetch CRM contract archive"),
                detail: "https://crm.internal/contracts/2026-q4",
                icon: "globe",
                status: "error",
              },
              {
                label: t("检索近 14 天客户通话逐字稿", "Search last 14d customer call transcripts"),
                detail: t("提取到迁移窗口与 SOC2 问卷卡点", "Extracted migration window & SOC 2 blockers"),
                icon: "search",
                status: "done",
                duration: "680ms",
              },
              {
                label: t("核对资料库合规白皮书", "Verify Library security brief"),
                detail: "Stevin-Security-Overview-2026Q4.pdf (v3)",
                icon: "tool",
                status: "done",
                duration: "210ms",
              },
            ],
          },
          sources: [
            {
              label: "feishu",
              title: t("Q4 重点客户续约台账 · 飞书多维表格", "Q4 Key Account Renewal Tracker · Feishu Base"),
              domain: "feishu",
              url: "https://feishu.cn/base/q4-renewal-tracker",
            },
            {
              label: "transcripts",
              title: t("星河科技迁移窗口对齐通话纪要 · 12/02", "Xinghe Tech Migration Window Call Notes · Dec 02"),
              domain: "stevin",
              url: "https://stevin.app/library/calls/xinghe-dec02",
            },
            {
              label: "docs",
              title: "Stevin-Security-Overview-2026Q4.pdf (v3) · Library",
              domain: "stevin",
              url: "https://stevin.app/library/security-overview-2026q4",
            },
          ],
          suggestions: [
            {
              label: t("生成续约跟踪表格", "Create a spreadsheet"),
              prompt: t(
                "把这两家 Q4 续约风险客户的金额、到期日、卡点和负责人整理成一份可导出表格。",
                "Create a structured renewal tracking spreadsheet for both Q4 at-risk accounts with ARR, renewal date, blocker, and owner.",
              ),
              icon: "sheet",
            },
          ],
          artifact: {
            title: t("Q4 重点客户续约风险清单", "Q4 Key Account Renewal Risk Brief"),
            subtitle: t("Stevin 文档 · 2 家重点客户", "Stevin Docs · 2 priority accounts"),
            kind: "doc",
            preview: t(
              "# Q4 重点客户续约风险清单\n\n## 1. 星河科技（¥48 万 · 12/20 到期）\n- **卡点**：数据迁移方案未签字，运维团队要求只读窗口 < 3 小时\n- **负责人**：林晓雨\n- **行动项**：周三前同步全量快照 + 增量日志回滚演练记录\n\n## 2. 云帆数据（¥32 万 · 12/31 到期）\n- **卡点**：采购安全合规问卷待补充 SOC2 摘要与数据驻留说明\n- **负责人**：陈思远\n- **行动项**：发送 `Stevin-Security-Overview-2026Q4.pdf`（v3）",
              "# Q4 Key Account Renewal Risk Brief\n\n## 1. Xinghe Tech ($68k ARR · Renews Dec 20)\n- **Blocker**: Migration plan unsigned; infra lead requires < 3h read-only window\n- **Owner**: Xiaoyu Lin\n- **Action**: Share snapshot + WAL rollback drill log before Wednesday\n\n## 2. Yunfan Data ($45k ARR · Renews Dec 31)\n- **Blocker**: Security questionnaire pending SOC 2 summary & data residency\n- **Owner**: Siyuan Chen\n- **Action**: Send `Stevin-Security-Overview-2026Q4.pdf` (v3)",
            ),
          },
          text: t(
            "已从飞书多维表格和最近两周的通话逐字稿中汇总了两家客户的状态：\n\n1. **星河科技**（年费 ¥48 万，到期 12 月 20 日）\n   - 风险点：数据迁移方案尚未签字，运维负责人希望确认只读窗口不超过 3 小时。\n   - 建议动作：本周三前由林晓雨同步回滚演练记录。\n\n2. **云帆数据**（年费 ¥32 万，到期 12 月 31 日）\n   - 风险点：采购流程卡在安全合规问卷，需要 SOC2 摘要与数据驻留说明。\n   - 建议动作：直接发送资料库里的最新安全白皮书。",
            "I pulled the latest status for both accounts from Feishu Base and the past two weeks of call transcripts:\n\n1. **Xinghe Tech** ($68k ARR, renews Dec 20)\n   - Risk: Data migration plan is still unsigned; their infra lead wants a guarantee that the read-only window stays under 3 hours.\n   - Next step: Have Xiaoyu share the rollback drill log before Wednesday.\n\n2. **Yunfan Data** ($45k ARR, renews Dec 31)\n   - Risk: Procurement is waiting on the security questionnaire (SOC 2 summary + data residency).\n   - Next step: Send the latest security brief from the Library.",
          ),
          created: minutesAgo(94),
        },
        {
          role: "user",
          speaker: me,
          text: t(
            "帮我起草一封发给星河科技技术总监的跟进邮件，语气直接一点，把迁移窗口和回滚时间写清楚。",
            "Draft a follow-up email to Xinghe's VP of Engineering. Keep it direct and state the migration window and rollback time clearly.",
          ),
          created: minutesAgo(62),
        },
        {
          role: "assistant",
          speaker: null,
          reasoning: {
            durationSec: 2,
            text: t(
              "按要求保持语气直接简洁，突出 2.5 小时维护窗口（上限 3 小时）、只读不影响查询、以及 20 分钟回滚保障三个关键信息点，方便技术总监直接回复拍板。",
              "Keeping the tone direct and concise: highlight the 2.5h maintenance window (3h cap), read-only query availability, and 20-minute rollback guarantee so the VP can sign off immediately.",
            ),
          },
          text: t(
            "草稿如下，你可以直接复制或让我通过邮件发送：\n\n> **主题**：星河科技数据迁移窗口与回滚方案确认\n>\n> 张总您好，\n>\n> 同步一下 12 月 12 日凌晨的迁移安排：维护窗口控制在 **2.5 小时内**（最晚不超过 3 小时），期间仅只读、不影响查询。我们已完成全量快照 + 增量日志的回滚演练，任何异常可在 **20 分钟内**恢复至迁移前状态。\n>\n> 如无其他疑问，麻烦回复确认，我们按此窗口锁定排期。",
            "Here is a draft you can send as-is or ask me to email:\n\n> **Subject**: Confirming Xinghe Tech migration window and rollback plan\n>\n> Hi Zhang,\n>\n> Quick confirmation for the Dec 12 maintenance window: total read-only window is **under 2.5 hours** (capped at 3 hours), with read queries unaffected. We completed a full snapshot + WAL rollback drill and can restore within **20 minutes** if anything unexpected comes up.\n>\n> Please reply to confirm so we can lock the schedule.",
          ),
          created: minutesAgo(61),
        },
        {
          role: "user",
          speaker: me,
          text: t(
            "很好，先存成草稿，顺便把云帆数据的安全白皮书链接发我一下。",
            "Looks great—save it as a draft and send me the link to Yunfan's security brief.",
          ),
          created: minutesAgo(18),
        },
        {
          role: "assistant",
          speaker: null,
          steps: {
            summary: t("已调用 邮件草稿、资料库，完成 2 步", "Used Mail Drafts, Library, completed 2 steps"),
            items: [
              {
                label: t("保存邮件草稿 · 星河科技数据迁移窗口确认", "Saved draft · Xinghe Tech migration confirmation"),
                icon: "doc",
                status: "done",
                duration: "310ms",
              },
              {
                label: t("检索资料库 · 安全合规白皮书", "Looked up Library · Security Overview"),
                detail: "Stevin-Security-Overview-2026Q4.pdf",
                icon: "search",
                status: "done",
                duration: "190ms",
              },
            ],
          },
          artifact: {
            title: "Stevin-Security-Overview-2026Q4.pdf",
            subtitle: t("资料库 · v3 · 上周二更新", "Library · v3 · Updated last Tuesday"),
            kind: "doc",
            preview: t(
              "# Stevin 安全合规白皮书（2026 Q4 · v3）\n\n- **认证范围**：SOC 2 Type II（连续审计中）、ISO 27001\n- **数据驻留**：支持中国大陆 / 新加坡 / 美西独立区域部署\n- **传输与静态加密**：TLS 1.3 + AES-256，支持企业自带密钥（BYOK）\n- **访问控制**：基于角色与资源范围的细粒度权限策略（RBAC）",
              "# Stevin Security Overview (2026 Q4 · v3)\n\n- **Compliance**: SOC 2 Type II (continuous monitoring), ISO 27001\n- **Data Residency**: Dedicated CN / SG / US-West regional deployments\n- **Encryption**: TLS 1.3 in transit, AES-256 at rest, BYOK supported\n- **Access Control**: Role & scope-based RBAC with full audit trail",
            ),
          },
          text: t(
            "已保存邮件草稿。云帆数据需要的文档是资料库中的 `Stevin-Security-Overview-2026Q4.pdf`（v3，上周二更新），已为你准备好附件引用。",
            "Draft saved. The document for Yunfan Data is `Stevin-Security-Overview-2026Q4.pdf` (v3, updated last Tuesday) in your Library.",
          ),
          created: minutesAgo(17),
        },
      ],
    },
    {
      session_id: "grp:kuei:feishu:oc_eng_release:om_9821",
      kind: "group",
      messages: [
        {
          role: "user",
          speaker: xiaoyu,
          text: t(
            "@Stevin 查一下昨晚 sandbox 环境的部署日志，session 接口上线后有没有 5xx 报错？",
            "@Stevin check last night's sandbox deployment logs—any 5xx errors after the sessions API went live?",
          ),
          created: hoursAgo(4),
        },
        {
          role: "assistant",
          speaker: null,
          reasoning: {
            durationSec: 3,
            text: t(
              "按路由前缀 `/api/sessions` 聚合 `sandbox.stevin.app` 过去 12 小时的 HTTP 状态码和 P95 延迟，确认 3 条 404 是否为正常的跨用户访问隔离用例。",
              "Aggregating 12h HTTP status codes and P95 latency for `/api/sessions*` on `sandbox.stevin.app`, and verifying whether the 3 `404` responses came from cross-user isolation tests.",
            ),
          },
          steps: {
            summary: t("已查询 Sandbox 日志，检查 3 个接口", "Queried Sandbox logs, checked 3 endpoints"),
            items: [
              {
                label: t("拉取 sandbox.stevin.app 访问日志（12h）", "Fetch sandbox.stevin.app access logs (12h)"),
                detail: t("共 268 条匹配请求", "268 matching requests"),
                icon: "code",
                status: "done",
                duration: "540ms",
              },
              {
                label: t("核对 404 来源 Trace ID", "Inspect 404 trace IDs"),
                detail: t("3 条均来自跨账号隔离测试", "All 3 from cross-account isolation tests"),
                icon: "search",
                status: "done",
                duration: "280ms",
              },
            ],
          },
          text: t(
            "检查了 `sandbox.stevin.app` 过去 12 小时的请求日志：\n\n- `/api/sessions`：共 142 次请求，全部 `200`，P95 延迟 `48ms`\n- `/api/sessions/{id}/messages`：共 89 次请求，`200` 占 86 次，`404` 占 3 次（均来自跨账号权限测试）\n- `/api/sessions/search`：共 37 次请求，全部 `200`，P95 延迟 `62ms`\n\n没有发现任何 `5xx` 错误。",
            "Checked `sandbox.stevin.app` logs over the last 12 hours:\n\n- `/api/sessions`: 142 requests, all `200`, P95 `48ms`\n- `/api/sessions/{id}/messages`: 89 requests (`86 × 200`, `3 × 404` from cross-user permission tests)\n- `/api/sessions/search`: 37 requests, all `200`, P95 `62ms`\n\nNo `5xx` errors observed.",
          ),
          created: hoursAgo(4),
        },
        {
          role: "user",
          speaker: me,
          text: t(
            "太好了，那 webui 这边今天就开始接这三个接口，先做一个可预览的 Demo。",
            "Great, we'll wire these three endpoints into the webui today starting with a previewable demo.",
          ),
          created: hoursAgo(3),
        },
        {
          role: "user",
          speaker: ming,
          text: t(
            "注意一下 `sessions:read` 是 unscoped 权限，只能看自己发过言的对话，管理员也不能看别人的。",
            "Keep in mind `sessions:read` is unscoped—everyone only sees conversations they spoke in, including admins.",
          ),
          created: hoursAgo(3),
        },
        {
          role: "assistant",
          speaker: null,
          text: t(
            "补充确认：接口侧还会以 `person.login_enabled_at` 作为时间下限，早于账号开通登录时间的消息不会返回，前端无需额外过滤。",
            "Confirmed: the API also enforces `person.login_enabled_at` as the lower bound, so messages prior to login activation are omitted server-side.",
          ),
          created: hoursAgo(2),
        },
      ],
    },
    {
      session_id: "dm:kuei:web:live_20261205_0915",
      kind: "dm",
      messages: [
        {
          role: "user",
          speaker: me,
          text: t(
            "今天上午和产品团队评审了新版导航，把讨论要点记一下。",
            "We reviewed the new navigation with the product team this morning—capture the key decisions.",
          ),
          created: hoursAgo(6),
        },
        {
          role: "assistant",
          speaker: null,
          text: t(
            "已记录本次导航评审要点：\n- 侧边栏保留「活动、实时对话、对话、自动化、资料库」五个核心工作区入口。\n- 「对话」页默认按最近活跃排序，支持按私聊 / 群聊 / 任务筛选与全文关键词搜索。\n- 详情页沿用统一的 `DetailHead` + 右侧属性栏结构，不引入新的视觉语言。",
            "Captured the navigation review decisions:\n- Keep five core workspace items in the sidebar: Activity, Live, Sessions, Automations, Library.\n- Sessions defaults to most recent activity, with DM / Group / Task filtering and full-text keyword search.\n- Detail view reuses the standard `DetailHead` + right facts column layout.",
          ),
          created: hoursAgo(6),
        },
      ],
    },
    {
      session_id: "kuei:task:t_4108:slack",
      kind: "task",
      messages: [
        {
          role: "user",
          speaker: me,
          text: t(
            "汇总本周 GitHub 仓库里所有已合并的 PR，按模块分类并标出影响范围。",
            "Summarize all merged PRs across our GitHub repos this week, grouped by module with impact notes.",
          ),
          created: daysAgo(1, 2),
        },
        {
          role: "assistant",
          speaker: null,
          text: t(
            "本周共合并 9 个 PR，主要分布在 3 个模块：\n\n| 模块 | PR | 变更摘要 |\n|---|---|---|\n| Console API | #1171 | 新增 `/api/sessions` 列表、消息与搜索接口 |\n| Voice | #1176 | 通话时长改为按实际接通时间记录 |\n| WebUI | #119, #120 | 统一 5 档字号层级，简化获取帮助入口 |\n\n完整报告已同步到 #weekly-digest 频道。",
            "9 PRs merged this week across 3 modules:\n\n| Module | PR | Summary |\n|---|---|---|\n| Console API | #1171 | Added `/api/sessions` list, messages, and search endpoints |\n| Voice | #1176 | Record call duration from actual connection time |\n| WebUI | #119, #120 | Unified 5-tier typography and simplified Get help entry |\n\nFull digest posted to #weekly-digest.",
          ),
          created: daysAgo(1, 2),
        },
      ],
    },
    {
      session_id: "grp:kuei:slack:C08DESIGN:1733201122",
      kind: "group",
      messages: [
        {
          role: "user",
          speaker: xiaoyu,
          text: t(
            "Figma 里新的会话列表图标定了吗？我们用 MessageSquare 还是 MessagesSquare？",
            "Did we finalize the icon for the Sessions nav item in Figma—MessageSquare or MessagesSquare?",
          ),
          created: daysAgo(1, 5),
        },
        {
          role: "user",
          speaker: me,
          text: t(
            "用 `MessageSquare`，和侧边栏其他单轮廓图标（Inbox、Mic、Zap、Folder）视觉重量最一致。",
            "Let's go with `MessageSquare`—it matches the visual weight of Inbox, Mic, Zap, and Folder.",
          ),
          created: daysAgo(1, 5),
        },
        {
          role: "assistant",
          speaker: null,
          text: t(
            "已记下规范：侧边栏入口统一 18px、strokeWidth 1.75 的 lucide 单轮廓图标，会话入口使用 `MessageSquare`。",
            "Noted: sidebar uses 18px lucide icons at strokeWidth 1.75; Sessions uses `MessageSquare`.",
          ),
          created: daysAgo(1, 5),
        },
      ],
    },
    {
      session_id: "dm:kuei:feishu:ou_siyuan_01",
      kind: "dm",
      messages: [
        {
          role: "user",
          speaker: me,
          text: t(
            "把上周客户调研的原始笔记做个长摘要，贴在这里方便我回头搜。",
            "Write a detailed summary of last week's customer interviews here so I can search it later.",
          ),
          created: daysAgo(2, 1),
        },
        {
          role: "assistant",
          speaker: null,
          text: t(
            "以下是 6 家受访客户的深度调研摘要：\n\n1. **搜索历史对话是最常被提到的刚需**：4/6 位负责人表示，经常在 Slack 或飞书里和 Stevin 讨论完方案后，过两周想找回当时的结论或 SQL，但聊天工具里的搜索噪音太大。\n2. **隐私边界非常明确**：所有受访管理员都赞同「只看自己参与过的对话」，避免员工担心私聊记录被旁观。\n3. **跨渠道聚合**：团队同时在 Slack、飞书和网页语音里用 Stevin，希望在一个统一入口按时间线回看，不需要回忆当时是在哪个软件里问的。\n4. **长回复可读性**：技术团队希望代码块、表格和引用块在回看时保持完整排版，不要压成纯文本……",
            "Detailed summary from 6 customer interviews:\n\n1. **Searching past conversations is the #1 request**: 4 of 6 leads said they often discuss plans or SQL with Stevin in Slack/Feishu and struggle to find the exact conclusion two weeks later due to chat noise.\n2. **Clear privacy boundaries**: Every admin interviewed agreed with strict own-only visibility so team members trust DM conversations.\n3. **Cross-channel timeline**: Teams use Stevin across Slack, Feishu, and Web Live and want one place to review history without remembering which channel they used.\n4. **Readable long replies**: Engineering teams want Markdown code blocks, tables, and quotes preserved when reviewing transcripts…",
          ),
          created: daysAgo(2, 1),
          truncated: true,
        },
      ],
    },
    {
      session_id: "dm:kuei:whatsapp:8613800138000",
      kind: "dm",
      messages: [
        {
          role: "user",
          speaker: me,
          text: t(
            "我刚落地上海，帮我查一下明天上午和客户会议的地址和参会人。",
            "Just landed in Shanghai—check the address and attendees for tomorrow morning's client meeting.",
          ),
          created: daysAgo(4, 3),
        },
        {
          role: "assistant",
          speaker: null,
          text: t(
            "明天（周三）10:00–11:30：**星河科技 Q4 方案对齐**\n- 地点：静安嘉里中心三座 22 层会议室 B\n- 参会人：张明远（星河科技）、李娜（星河科技）、陈思远、林晓雨\n- 备注：已将会议议程 PDF 发送到你的邮箱。",
            "Tomorrow (Wed) 10:00–11:30: **Xinghe Tech Q4 Alignment**\n- Location: Jing'an Kerry Centre Tower 3, 22F Room B\n- Attendees: Mingyuan Zhang, Na Li, Siyuan Chen, Xiaoyu Lin\n- Note: Agenda PDF has been sent to your email.",
          ),
          created: daysAgo(4, 3),
        },
      ],
    },
    {
      session_id: "kuei:task:t_3992:feishu",
      kind: "task",
      messages: [
        {
          role: "user",
          speaker: me,
          text: t(
            "检查一下 11 月的云服务账单异常增长，找出消耗最高的三个模型或服务。",
            "Investigate the November cloud spend spike and identify the top 3 drivers.",
          ),
          created: daysAgo(6, 2),
        },
        {
          role: "assistant",
          speaker: null,
          text: t(
            "11 月账单环比增长 18.4%，前三大来源：\n1. 语音实时转写（+¥4,200）：新增两家试点客户的日常例会录制。\n2. 自动化定时任务（+¥2,150）：每日巡检任务频率由 1 次/天调整为 4 次/天。\n3. 向量索引存储（+¥890）：资料库新增 420 份 PDF 文档。",
            "November spend grew 18.4% MoM. Top 3 drivers:\n1. Live transcription (+$590): Two new pilot teams recording daily standups.\n2. Scheduled automations (+$300): Daily check job changed from 1×/day to 4×/day.\n3. Vector storage (+$125): 420 new PDF files indexed in Library.",
          ),
          created: daysAgo(6, 2),
        },
      ],
    },
    {
      session_id: "grp:kuei:slack:C05ONCALL:1732590011",
      kind: "group",
      messages: [
        {
          role: "user",
          speaker: ming,
          text: t(
            "@Stevin 帮我看下 pgvector 连接池是不是打满了，刚告警了。",
            "@Stevin check if the pgvector connection pool is saturated—an alert just fired.",
          ),
          created: daysAgo(9, 1),
        },
        {
          role: "assistant",
          speaker: null,
          text: t(
            "当前活跃连接 18/20，主要来自批量资料导入任务（持续 6 分钟）。导入队列还剩 3 个文件，预计 90 秒内释放回正常水位。",
            "Active connections are at 18/20, mostly from a batch Library import running for 6 minutes. 3 files remain; pool usage should normalize within 90 seconds.",
          ),
          created: daysAgo(9, 1),
        },
        {
          role: "user",
          speaker: me,
          text: t(
            "收到，等导入完成后帮我把导入并发上限从 8 调到 4。",
            "Got it—once the import finishes, lower the import concurrency cap from 8 to 4.",
          ),
          created: daysAgo(9, 1),
        },
      ],
    },
    {
      session_id: "dm:kuei:slack:U04SIYUAN:onboarding",
      kind: "dm",
      messages: [
        {
          role: "user",
          speaker: me,
          text: t(
            "给新加入的后端工程师写一份本地跑通 Stevin Core + WebUI 的速查清单。",
            "Write a quickstart checklist for a new backend engineer to run Stevin Core + WebUI locally.",
          ),
          created: daysAgo(15, 4),
        },
        {
          role: "assistant",
          speaker: null,
          text: t(
            "本地联调速查清单：\n1. 启动数据库：`docker compose up -d pgvector`\n2. 初始化表结构：`docker compose run --rm bot init-db`\n3. 启动核心服务：`docker compose up -d`\n4. 启动前端：`VITE_AUTH_MODE=live HL_CORE_URL=http://localhost:8080 npm run dev`",
            "Local dev quickstart:\n1. Start Postgres: `docker compose up -d pgvector`\n2. Initialize schema: `docker compose run --rm bot init-db`\n3. Start core: `docker compose up -d`\n4. Start webui: `VITE_AUTH_MODE=live HL_CORE_URL=http://localhost:8080 npm run dev`",
          ),
          created: daysAgo(15, 4),
        },
      ],
    },
    {
      session_id: "grp:kuei:feishu:oc_gtm_weekly:om_7402",
      kind: "group",
      messages: [
        {
          role: "user",
          speaker: me,
          text: t(
            "拉一下 11 月试用转付费的漏斗数据，按来源渠道拆开。",
            "Pull November's trial-to-paid funnel broken down by acquisition channel.",
          ),
          created: daysAgo(22, 2),
        },
        {
          role: "assistant",
          speaker: null,
          text: t(
            "11 月试用转付费总转化率 **24.6%**（环比 +3.1pp）：\n- 客户推荐：38.2%\n- 官网自然流量：21.5%\n- 社区与内容：17.8%",
            "November overall trial-to-paid conversion was **24.6%** (+3.1pp MoM):\n- Referrals: 38.2%\n- Organic website: 21.5%\n- Community & content: 17.8%",
          ),
          created: daysAgo(22, 2),
        },
      ],
    },
    {
      session_id: "dm:kuei:phone:call_88412",
      kind: "dm",
      messages: [
        {
          role: "user",
          speaker: me,
          text: t(
            "刚才电话里提到的三项合同修改点，帮我整理成发给法务的确认清单。",
            "Turn the three contract redlines from that phone call into a checklist for legal.",
          ),
          created: daysAgo(35, 1),
        },
        {
          role: "assistant",
          speaker: null,
          text: t(
            "已整理 3 项法务确认点：\n1. 数据保留期从默认 365 天调整为 180 天。\n2. 增加独立租户加密密钥（BYOK）补充条款。\n3. SLA 响应时间明确区分 P0（15 分钟）与 P1（2 小时）。",
            "Legal review checklist:\n1. Reduce default data retention from 365 days to 180 days.\n2. Add BYOK encryption addendum.\n3. Specify SLA response times for P0 (15 min) and P1 (2 hours).",
          ),
          created: daysAgo(35, 1),
        },
      ],
    },
  ]

  // Assign monotonically increasing message IDs across sessions so cursor paging
  // (`before_id`, `next_before_id`, `earlier_before_id`) behaves identically to Postgres.
  let nextId = 1000
  // Build from oldest session to newest so newer sessions have higher `last_id`.
  const records: DemoSessionRecord[] = []
  for (let i = raw.length - 1; i >= 0; i--) {
    const item = raw[i]
    const messages: SessionMessage[] = item.messages.map((m) => ({
      id: ++nextId,
      role: m.role,
      speaker: m.speaker,
      text: m.text,
      truncated: Boolean(m.truncated),
      created: m.created,
      ...(m.reasoning ? { reasoning: m.reasoning } : {}),
      ...(m.steps ? { steps: m.steps } : {}),
      ...(m.artifact ? { artifact: m.artifact } : {}),
      ...(m.sources ? { sources: m.sources } : {}),
      ...(m.suggestions ? { suggestions: m.suggestions } : {}),
    }))
    const firstUser = messages.find((m) => m.role === "user")
    const title = (firstUser?.text ?? "").trim().slice(0, 120)
    records.push({
      summary: {
        session_id: item.session_id,
        kind: item.kind,
        title,
        first_at: messages[0]?.created ?? null,
        last_at: messages[messages.length - 1]?.created ?? null,
        message_count: messages.length,
      },
      last_id: messages[messages.length - 1]?.id ?? nextId,
      messages,
    })
  }
  // Newest activity first (matches `ORDER BY last_id DESC`).
  return records.reverse()
}

let cachedDemo: DemoSessionRecord[] | null = null
let demoVersion = 0
const demoListeners = new Set<() => void>()

function demoRecords(): DemoSessionRecord[] {
  if (!cachedDemo) cachedDemo = buildDemoSessions()
  return cachedDemo
}

export function subscribeDemoSessions(listener: () => void): () => void {
  demoListeners.add(listener)
  return () => demoListeners.delete(listener)
}

export function getDemoSessionsVersion(): number {
  return demoVersion
}

const pinnedSessions = new Set<string>()
const archivedSessions = new Set<string>()
const titleOverrides = new Map<string, string>()

function notifyDemo() {
  demoVersion += 1
  for (const fn of demoListeners) fn()
}

export function isSessionPinned(sessionId: string): boolean {
  return pinnedSessions.has(sessionId)
}

export function isSessionArchived(sessionId: string): boolean {
  return archivedSessions.has(sessionId)
}

export function readableSessionTitle(raw: string): string {
  const text = raw
    .trim()
    .replace(/`([^`]*)`/g, "$1")
    .replace(/^#{1,6}\s*/, "")
    .replace(/\*\*|__/g, "")
    .replace(/\s+/g, " ")
    .trim()
  if (/^\[Background task execution\]/i.test(text)) {
    const named = text.match(/task #\w+ \("([\s\S]+?)("\)|$)/)
    const name = named?.[1]?.trim()
    return name ? `${name}${named?.[2] ? "" : "…"}` : tr("后台任务")
  }
  if (/^Voice conversation context/i.test(text)) return tr("语音通话")
  return text
}

export function getSessionTitle(sessionId: string, fallback: string): string {
  return titleOverrides.get(sessionId) ?? readableSessionTitle(fallback)
}

// Core cuts a session title short, so a background task's full name comes from the task itself.
export function useSessionTitle(sessionId: string, fallback: string): string {
  const taskId = /^\[Background task execution\]/i.test(fallback.trim()) ? sessionId.match(/:task:([\w-]+)$/)?.[1] : undefined
  const task = useQuery({
    queryKey: ["tasks", "detail", taskId],
    queryFn: () => api<{ title?: string }>(`/api/tasks/${encodeURIComponent(taskId!)}`),
    enabled: !!taskId,
    staleTime: 5 * 60_000,
    retry: false,
  })
  return getSessionTitle(sessionId, task.data?.title?.trim() || fallback)
}

export function togglePinSession(sessionId: string): boolean {
  const next = !pinnedSessions.has(sessionId)
  if (next) pinnedSessions.add(sessionId)
  else pinnedSessions.delete(sessionId)
  notifyDemo()
  return next
}

export function toggleArchiveSession(sessionId: string): boolean {
  const next = !archivedSessions.has(sessionId)
  if (next) archivedSessions.add(sessionId)
  else archivedSessions.delete(sessionId)
  notifyDemo()
  return next
}

export function renameDemoSession(sessionId: string, nextTitle: string): boolean {
  const trimmed = nextTitle.trim()
  if (!trimmed) return false
  titleOverrides.set(sessionId, trimmed)
  const rec = demoRecords().find((r) => r.summary.session_id === sessionId)
  if (rec) {
    rec.summary = { ...rec.summary, title: trimmed }
  }
  notifyDemo()
  return true
}

export function deleteDemoSession(sessionId: string): boolean {
  const records = demoRecords()
  const idx = records.findIndex((r) => r.summary.session_id === sessionId)
  if (idx < 0) return false
  records.splice(idx, 1)
  pinnedSessions.delete(sessionId)
  archivedSessions.delete(sessionId)
  titleOverrides.delete(sessionId)
  notifyDemo()
  return true
}

export type SessionProgressItem = {
  label: string
  status: "done" | "active" | "pending"
}

export function buildSessionInspector(
  sessionId: string,
  messages: SessionMessage[],
): {
  progress: SessionProgressItem[]
  artifacts: SessionArtifact[]
  tools: string[]
  skills: string[]
} {
  const artifacts: SessionArtifact[] = []
  const tools = new Set<string>()
  for (const m of messages) {
    if (m.artifact) artifacts.push(m.artifact)
    if (m.steps) {
      for (const item of m.steps.items) {
        tools.add(item.label.split("·")[0].trim())
      }
    }
  }

  if (sessionId === "dm:kuei:slack:U04SIYUAN") {
    return {
      progress: [
        { label: t("梳理 Q4 重点客户续约台账", "Review Q4 renewal tracker"), status: "done" },
        { label: t("起草星河科技迁移确认邮件", "Draft Xinghe migration email"), status: "done" },
        { label: t("准备云帆数据安全白皮书交付", "Prepare Yunfan security brief"), status: "active" },
      ],
      artifacts,
      tools: Array.from(tools),
      skills: ["docs", "feishu-base", "mail-draft"],
    }
  }

  if (sessionId === "grp:kuei:feishu:oc_eng_release:om_9821") {
    return {
      progress: [
        { label: t("排查 Sandbox 12h 请求日志", "Check 12h Sandbox access logs"), status: "done" },
        { label: t("确认跨账号 404 隔离用例", "Verify cross-account 404 isolation"), status: "done" },
        { label: t("对齐 WebUI 会话入口接入", "Align WebUI sessions integration"), status: "active" },
      ],
      artifacts,
      tools: Array.from(tools),
      skills: ["logs", "sandbox-ops"],
    }
  }

  return {
    progress: [],
    artifacts,
    tools: Array.from(tools),
    skills: tools.size > 0 ? ["workspace", "docs"] : [],
  }
}

export function appendDemoMessage(
  sessionId: string,
  msg: Omit<SessionMessage, "id">,
): SessionMessage | null {
  const records = demoRecords()
  const idx = records.findIndex((r) => r.summary.session_id === sessionId)
  if (idx < 0) return null
  const maxId = records.reduce((m, r) => Math.max(m, r.last_id), 1000)
  const createdMsg: SessionMessage = { ...msg, id: maxId + 1 }
  const rec = records[idx]
  rec.messages = [...rec.messages, createdMsg]
  rec.last_id = createdMsg.id
  rec.summary = {
    ...rec.summary,
    last_at: createdMsg.created ?? new Date().toISOString(),
    message_count: rec.messages.length,
  }
  if (idx > 0) {
    records.splice(idx, 1)
    records.unshift(rec)
  }
  demoVersion += 1
  for (const fn of demoListeners) fn()
  return createdMsg
}

export function createDemoSession(prompt: string): SessionSummary {
  const records = demoRecords()
  const maxId = records.reduce((m, r) => Math.max(m, r.last_id), 1000)
  const now = new Date().toISOString()
  const sessionId = `dm:kuei:web:new_${Date.now()}`
  const me = lang === "en" ? "Siyuan Chen" : "陈思远"
  const reply =
    lang === "en"
      ? `Got it—I've reviewed your workspace context for:\n\n> ${prompt.trim()}\n\nHere's a quick breakdown to get started:\n\n- **Context checked**: Pulled relevant workspace notes and recent activity.\n- **Next step**: Tell me which detail you want to refine, or reply below to continue the thread.`
      : `收到，我已结合工作区上下文帮你整理了初步思路：\n\n> ${prompt.trim()}\n\n- **已完成检查**：检索了近期相关记录与文档上下文。\n- **下一步**：你可以直接在下方继续追问，或指定需要补充的重点细节。`
  const messages: SessionMessage[] = [
    { id: maxId + 1, role: "user", speaker: me, text: prompt.trim(), truncated: false, created: now },
    {
      id: maxId + 2,
      role: "assistant",
      speaker: null,
      text: reply,
      truncated: false,
      created: now,
      reasoning: {
        durationSec: 2,
        text:
          lang === "en"
            ? "Understanding the user's request, checking recent workspace context, and structuring a concise starting response."
            : "理解当前问题意图，先核对工作区近期上下文与相关文档，再给出结构化的初步结论与下一步建议。",
      },
      steps: {
        summary:
          lang === "en"
            ? "Used Workspace Context, checked 2 sources"
            : "已调用 工作区上下文，检索 2 项记录",
        items: [
          {
            label: lang === "en" ? "Search workspace documents" : "检索工作区相关文档",
            icon: "search",
            status: "done",
            duration: "320ms",
          },
          {
            label: lang === "en" ? "Load recent activity context" : "加载近期活动上下文",
            icon: "doc",
            status: "done",
            duration: "180ms",
          },
        ],
      },
    },
  ]
  const summary: SessionSummary = {
    session_id: sessionId,
    kind: "dm",
    title: prompt.trim().slice(0, 120),
    first_at: now,
    last_at: now,
    message_count: messages.length,
  }
  records.unshift({ summary, last_id: maxId + 2, messages })
  demoVersion += 1
  for (const fn of demoListeners) fn()
  return summary
}

export function demoListSessions(beforeId?: number | null, limit = 8): SessionListResponse {
  const all = demoRecords()
  const filtered = beforeId != null ? all.filter((r) => r.last_id < beforeId) : all
  const slice = filtered.slice(0, limit)
  return {
    sessions: slice.map((r) => r.summary),
    next_before_id: slice.length === limit && filtered.length > limit ? slice[slice.length - 1].last_id : null,
  }
}

export function demoSessionSummary(sessionId: string): SessionSummary | undefined {
  return demoRecords().find((r) => r.summary.session_id === sessionId)?.summary
}

export function demoSessionMessages(
  sessionId: string,
  beforeId?: number | null,
  limit = 4,
  aroundId?: number | null,
): SessionMessagesResponse | null {
  const rec = demoRecords().find((r) => r.summary.session_id === sessionId)
  if (!rec) return null
  if (aroundId != null) {
    // Demo sessions are short: open from a little before the target through the newest.
    const at = rec.messages.findIndex((m) => m.id === aroundId)
    if (at >= 0) {
      const page = rec.messages.slice(Math.max(0, at - Math.floor(limit / 2)))
      return {
        session_id: sessionId,
        messages: page,
        earlier_before_id: page[0].id !== rec.messages[0].id ? page[0].id : null,
        later_after_id: null,
        around_found: true,
      }
    }
  }
  const eligible = beforeId != null ? rec.messages.filter((m) => m.id < beforeId) : rec.messages
  const page = eligible.slice(-limit)
  const hasEarlier = eligible.length > page.length
  return {
    session_id: sessionId,
    messages: page,
    earlier_before_id: hasEarlier && page.length > 0 ? page[0].id : null,
    ...(aroundId != null ? { around_found: false } : {}),
  }
}

const SNIPPET_CHARS = 180
function makeSnippet(text: string, terms: string[]): string {
  const low = text.toLowerCase()
  let at = -1
  for (const term of terms) {
    const idx = low.indexOf(term.toLowerCase())
    if (idx >= 0 && (at < 0 || idx < at)) at = idx
  }
  const start = Math.max(0, (at < 0 ? 0 : at) - Math.floor(SNIPPET_CHARS / 3))
  const cut = text.slice(start, start + SNIPPET_CHARS)
  return (start > 0 ? "…" : "") + cut + (start + SNIPPET_CHARS < text.length ? "…" : "")
}

export function demoSearchSessions(q: string, since?: string | null, limit = 20): SessionSearchResponse {
  const terms = q.trim().split(/\s+/).filter(Boolean).slice(0, 8)
  if (!terms.length) return { hits: [] }
  const sinceMs = since ? Date.parse(since) : null
  const hits: SessionSearchHit[] = []
  for (const rec of demoRecords()) {
    for (const m of rec.messages) {
      if (sinceMs && m.created && Date.parse(m.created) < sinceMs) continue
      const low = m.text.toLowerCase()
      const matched = terms.reduce((n, term) => (low.includes(term.toLowerCase()) ? n + 1 : n), 0)
      if (matched > 0) {
        hits.push({
          session_id: rec.summary.session_id,
          message_id: m.id,
          role: m.role,
          speaker: m.speaker,
          snippet: makeSnippet(m.text, terms),
          created: m.created,
          matched,
        })
      }
    }
  }
  hits.sort((a, b) => b.matched - a.matched || b.message_id - a.message_id)
  return { hits: hits.slice(0, limit) }
}
