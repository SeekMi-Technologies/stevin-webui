export type TaskStatus = "running" | "review" | "done" | "failed" | "queued" | "cancelled"

export const STATUS_LABEL: Record<TaskStatus, string> = {
  running: "进行中",
  review: "待审批",
  done: "已完成",
  failed: "失败",
  queued: "排队中",
  cancelled: "已取消",
}

export type Task = {
  id: number
  title: string
  status: TaskStatus
  requester: string
  source: "飞书" | "控制台" | "自动化" | "实时对话"
  day: "今天" | "昨天" | "10月22日" | "10月21日"
  time: string
  duration: string
  model: string
  goal: string
  steps: string[]
  approval?: string
  result?: string
}

export const tasks: Task[] = [
  { id: 1284, title: "整理本周销售线索并同步到多维表格", status: "running", requester: "林晓雨", source: "飞书", day: "今天", time: "14:32", duration: "6 分钟", model: "gpt-5.1", goal: "把本周 CRM 里新增的 42 条线索按地区和意向度整理，写入「销售线索 W43」多维表格。", steps: ["读取 CRM 导出（42 条）", "按地区归类", "评估意向度", "写入多维表格（进行中 28/42）"] },
  { id: 1283, title: "删除 Q2 过期的测试日程", status: "review", requester: "周子航", source: "飞书", day: "今天", time: "14:05", duration: "1 分钟", model: "gpt-5.1", goal: "清理 Q2 遗留的 17 个测试日程。", steps: ["查询日历：找到 17 个日程", "等待审批：删除 17 个日程"], approval: "删除 17 个日程（calendar.events.delete）" },
  { id: 1282, title: "给新入职的 3 位同事开通账号", status: "review", requester: "陈思远", source: "控制台", day: "今天", time: "13:48", duration: "2 分钟", model: "gpt-5.1", goal: "为王一鸣、赵可欣、李想开通控制台账号，并在飞书私信发送临时密码。", steps: ["核对通讯录：3 人均已同步", "等待审批：开通 3 个账号"], approval: "开通 3 个账号并发送临时密码（people.provision）" },
  { id: 1281, title: "汇总昨天客服群的未读消息", status: "done", requester: "林晓雨", source: "实时对话", day: "今天", time: "11:20", duration: "3 分钟", model: "gpt-5.1-mini", goal: "我离开期间客服群聊了什么？", steps: ["读取 214 条未读", "按话题聚类", "生成速览"], result: "共 214 条消息，主要 3 个话题：退款流程变更（58 条）、iOS 18 登录问题（41 条）、周五团建（23 条）。已把速览发到你的飞书私信。" },
  { id: 1280, title: "每日站会纪要", status: "done", requester: "自动化 · 每日站会", source: "自动化", day: "今天", time: "10:00", duration: "4 分钟", model: "gpt-5.1-mini", goal: "根据站会录音生成纪要并发到研发群。", steps: ["转写录音（18 分钟）", "提取待办 7 项", "发送到「研发群」"], result: "纪要已发送，7 项待办已建为飞书任务并指派。" },
  { id: 1279, title: "核对 9 月供应商发票金额", status: "failed", requester: "王佳琪", source: "飞书", day: "今天", time: "09:41", duration: "2 分钟", model: "gpt-5.1", goal: "核对 9 月 36 张供应商发票与采购单的金额是否一致。", steps: ["读取发票文件夹", "无法访问「财务/2026-09」：缺少 drive.read 权限"], result: "没有执行成功，什么都没做。缺少云文档读取权限，请在「权限」页给成员开启 data:read。" },
  { id: 1278, title: "生成 W43 周报草稿", status: "queued", requester: "自动化 · 周报", source: "自动化", day: "今天", time: "09:00", duration: "—", model: "gpt-5.1", goal: "汇总本周各项目进展生成周报草稿。", steps: ["排队中，等待前一个任务完成"] },
  { id: 1277, title: "把产品需求文档移进知识库", status: "done", requester: "周子航", source: "飞书", day: "昨天", time: "18:12", duration: "5 分钟", model: "gpt-5.1", goal: "把 12 篇 PRD 移到「产品/需求」知识库并整理目录。", steps: ["找到 12 篇文档", "新建 3 个目录", "移动 12 篇文档"], result: "12 篇文档已移入知识库，按「增长 / 支付 / 平台」分了 3 个目录。" },
  { id: 1276, title: "预订周四下午的大会议室", status: "done", requester: "陈思远", source: "实时对话", day: "昨天", time: "16:30", duration: "1 分钟", model: "gpt-5.1-mini", goal: "周四 14:00–16:00 订一个能坐 12 人的会议室。", steps: ["查询空闲会议室", "预订「长城厅」"], result: "已预订长城厅（12 人，带投屏），周四 14:00–16:00。" },
  { id: 1275, title: "统计 10 月活跃用户留存", status: "done", requester: "赵可欣", source: "控制台", day: "昨天", time: "15:02", duration: "8 分钟", model: "gpt-5.1", goal: "计算 10 月新用户第 1/7/14 日留存。", steps: ["读取埋点表", "运行 Python 计算", "生成图表"], result: "D1 留存 41.2%，D7 22.8%，D14 17.5%；D7 比 9 月提升 2.1 个百分点。" },
  { id: 1274, title: "回复 GitHub issue #482", status: "cancelled", requester: "李想", source: "飞书", day: "昨天", time: "11:47", duration: "—", model: "gpt-5.1", goal: "起草对 issue #482 的回复。", steps: ["已取消"] },
  { id: 1273, title: "整理面试反馈", status: "done", requester: "王佳琪", source: "飞书", day: "10月22日", time: "17:20", duration: "3 分钟", model: "gpt-5.1-mini", goal: "汇总 5 位面试官对候选人的反馈。", steps: ["读取 5 份反馈", "生成对比表"], result: "对比表已写入「招聘/前端工程师」文档。" },
  { id: 1272, title: "清理重复的客户记录", status: "failed", requester: "林晓雨", source: "控制台", day: "10月22日", time: "10:05", duration: "1 分钟", model: "gpt-5.1", goal: "合并多维表格里重复的客户记录。", steps: ["识别 23 组重复", "审批被拒绝"], result: "审批被拒绝，什么都没做。" },
  { id: 1271, title: "翻译发布说明到英文", status: "done", requester: "赵可欣", source: "飞书", day: "10月21日", time: "14:44", duration: "2 分钟", model: "gpt-5.1-mini", goal: "把 v3.8 发布说明翻译成英文。", steps: ["翻译", "术语校对"], result: "英文版已附在原文档末尾。" },
]

export const checklist = [
  { key: "连接飞书或 Lark", done: true },
  { key: "设置登录密码", done: true },
  { key: "同步通讯录", done: true },
  { key: "关联你的身份", done: true },
  { key: "批准权限", done: false },
  { key: "安装第一个 MCP", done: false },
]

export const transcript = [
  { who: "you", text: "帮我看看今天下午还有哪些会。", at: "14:41:03" },
  { who: "assistant", text: "下午有两个：15:00 和设计组的评审，在长城厅；16:30 是和客户的周会，线上。", at: "14:41:06" },
  { who: "you", text: "把 16:30 那个推到明天同一时间，然后通知一下参会的人。", at: "14:41:20" },
  { who: "work", text: "改期「客户周会」到 10月26日 16:30 并通知 4 位参会人", at: "14:41:22" },
  { who: "assistant", text: "好，这个需要你确认一下：把客户周会改到明天 16:30，并给 4 位参会人发通知。", at: "14:41:23" },
  { who: "you", text: "另外把今天客服群的未读也总结给我。", at: "14:41:41" },
  { who: "work", text: "汇总「客服群」今天的 214 条未读消息", at: "14:41:42" },
  { who: "assistant", text: "在处理了，结果出来我念给你。", at: "14:41:43" },
] as const

export const liveAsks = [
  { title: "改期「客户周会」", detail: "从 今天 16:30 改到 10月26日 16:30，并给林晓雨、周子航、陈思远、Tom Lee 发送通知。", tool: "calendar.events.update" },
  { title: "删除「Q2 测试日程」17 个", detail: "删除 4 月–6 月标记为「测试」的 17 个日程。删除不可撤销。", tool: "calendar.events.delete" },
  { title: "在研发群发送消息", detail: "「16:30 的客户周会改到明天同一时间，请留意新邀请。」", tool: "im.message.send" },
]

export type TriggerKind = "schedule" | "base" | "github" | "webhook"
export const TRIGGER_LABEL: Record<TriggerKind, string> = { schedule: "按时间", base: "多维表格", github: "GitHub", webhook: "Webhook" }

export type Automation = {
  id: number
  name: string
  trigger: TriggerKind
  rule: string
  enabled: boolean
  last: string
  lastOk: boolean
  runs7d: number
  owner: string
  goal: string
  model?: string
  limit?: string
}

export const automations: Automation[] = [
  { id: 41, name: "每日站会纪要", trigger: "schedule", rule: "工作日 10:00", enabled: true, last: "今天 10:00", lastOk: true, runs7d: 5, owner: "周子航", goal: "转写站会录音，提取待办并发到研发群。" },
  { id: 40, name: "周报草稿", trigger: "schedule", rule: "每周五 09:00", enabled: true, last: "今天 09:00", lastOk: true, runs7d: 1, owner: "林晓雨", goal: "汇总各项目进展，写成周报草稿发给我审阅。" },
  { id: 39, name: "新线索自动分配", trigger: "base", rule: "「销售线索」新增记录", enabled: true, last: "今天 14:12", lastOk: true, runs7d: 63, owner: "林晓雨", goal: "按地区把新线索指派给对应销售，并在飞书提醒。" },
  { id: 38, name: "PR 合并后更新发布说明", trigger: "github", rule: "main 分支 PR 合并", enabled: true, last: "昨天 19:44", lastOk: false, runs7d: 18, owner: "李想", goal: "把合并的 PR 标题归类写进「发布说明 - 草稿」文档。" },
  { id: 37, name: "工单升级提醒", trigger: "webhook", rule: "POST /hooks/a8f3…", enabled: true, last: "昨天 16:02", lastOk: true, runs7d: 9, owner: "王佳琪", goal: "收到 P1 工单时在客服群 @ 值班人。" },
  { id: 36, name: "月初对账提醒", trigger: "schedule", rule: "每月 1 日 09:30", enabled: true, last: "10月1日 09:30", lastOk: true, runs7d: 0, owner: "王佳琪", goal: "提醒财务开始对账，附上上月的发票清单。" },
  { id: 35, name: "Issue 自动打标签", trigger: "github", rule: "新 issue 创建", enabled: false, last: "10月18日 11:20", lastOk: true, runs7d: 0, owner: "李想", goal: "根据 issue 内容打上 area/* 与 kind/* 标签。" },
  { id: 34, name: "周末值班交接", trigger: "schedule", rule: "每周五 18:00", enabled: false, last: "10月17日 18:00", lastOk: true, runs7d: 0, owner: "陈思远", goal: "把本周未关闭的事项整理给周末值班的同事。" },
]

export type LibItem = {
  id: number
  name: string
  kind: "逐字稿" | "文件"
  owner: string
  size: string
  created: string
  parts?: number
  summary?: string
}

export const library: LibItem[] = [
  { id: 1, name: "客户周会 · 星河科技", kind: "逐字稿", owner: "林晓雨", size: "38 分钟", created: "今天 11:02", parts: 5 },
  { id: 2, name: "W43 销售线索汇总.xlsx", kind: "文件", owner: "林晓雨", size: "84 KB", created: "今天 10:47" },
  { id: 3, name: "研发站会 10-25", kind: "逐字稿", owner: "周子航", size: "18 分钟", created: "今天 10:00", parts: 3 },
  { id: 4, name: "10月留存分析.png", kind: "文件", owner: "赵可欣", size: "212 KB", created: "昨天 15:10" },
  { id: 5, name: "retention_oct.py", kind: "文件", owner: "赵可欣", size: "3.2 KB", created: "昨天 15:08" },
  { id: 6, name: "设计评审 · 结账流程", kind: "逐字稿", owner: "陈思远", size: "52 分钟", created: "昨天 14:00", parts: 7 },
  { id: 7, name: "面试 · 前端工程师 · 候选人 B", kind: "逐字稿", owner: "王佳琪", size: "45 分钟", created: "10月22日 16:00", parts: 6 },
  { id: 8, name: "面试反馈对比.md", kind: "文件", owner: "王佳琪", size: "6.1 KB", created: "10月22日 17:22" },
  { id: 9, name: "v3.8 release notes (EN).md", kind: "文件", owner: "赵可欣", size: "4.8 KB", created: "10月21日 14:46" },
  { id: 10, name: "供应商电话 · 华东物流", kind: "逐字稿", owner: "王佳琪", size: "12 分钟", created: "10月20日 10:31", parts: 2 },
  { id: 11, name: "季度复盘 · Q3", kind: "逐字稿", owner: "周子航", size: "1 小时 24 分", created: "10月18日 15:00", parts: 11 },
  { id: 12, name: "invoice_check_sep.csv", kind: "文件", owner: "王佳琪", size: "18 KB", created: "10月17日 09:12" },
]

export const transcriptPreview = [
  { who: "林晓雨", at: "00:00", text: "那我们开始吧，今天主要过一下 11 月的上线计划。" },
  { who: "张总（星河）", at: "00:12", text: "好的。我们这边最关心的还是数据迁移的窗口期。" },
  { who: "林晓雨", at: "00:31", text: "迁移我们建议放在 11 月 8 号凌晨，预计 3 个小时，期间只读。" },
  { who: "张总（星河）", at: "01:05", text: "3 个小时可以接受。回滚方案有吗？" },
  { who: "林晓雨", at: "01:14", text: "有，全量快照加增量日志，回滚 20 分钟以内。文档会后发您。" },
]

export type Integration = {
  id: string
  name: string
  desc: string
  status: "connected" | "off" | "error" | "deprecated"
  caps: number
  icon: "message" | "git" | "chart" | "book" | "globe" | "code" | "package"
}

export const integrations: Integration[] = [
  { id: "feishu", name: "飞书", desc: "在飞书工作区接收请求并发送结果。", status: "connected", caps: 9, icon: "message" },
  { id: "lark", name: "Lark", desc: "在 Lark 工作区接收请求并发送结果。同一时间只能启用一个聊天工作区，连接 Lark 会替换飞书。", status: "off", caps: 9, icon: "message" },
  { id: "github", name: "GitHub", desc: "读取仓库，并处理 issue 和 pull request。", status: "connected", caps: 4, icon: "git" },
  { id: "langfuse", name: "Langfuse", desc: "查看 Stevin 的运行记录并写入评估分数。", status: "error", caps: 2, icon: "chart" },
  { id: "web_search", name: "网页搜索", desc: "搜索公开网络上的最新信息。无需账号或 API key；默认关闭，启用后才会使用。", status: "connected", caps: 1, icon: "globe" },
  { id: "code_exec", name: "代码执行", desc: "让助手写一段简短的 Python 程序，对已拿到的数据做计算——汇总、关联、排序、生成文件。运行时没有网络。", status: "connected", caps: 1, icon: "code" },
  { id: "code_packages", name: "安装 Python 包", desc: "程序缺少某个库时，把预编译的 wheel 安装进代码沙箱，只在那一次运行可用。", status: "off", caps: 1, icon: "package" },
  { id: "notion", name: "Notion", desc: "已弃用——请改到 MCP 页面安装 Notion。已有连接在断开前可继续使用。", status: "deprecated", caps: 3, icon: "book" },
]

export const mcpInstalled = [
  { id: "linear", name: "Linear", source: "托管", tools: 23, enabled: 18, connected: true, desc: "查询和创建 issue、管理项目与周期。" },
  { id: "notion", name: "Notion", source: "托管", tools: 15, enabled: 15, connected: true, desc: "读写页面与数据库。" },
  { id: "sentry", name: "Sentry", source: "托管", tools: 11, enabled: 6, connected: false, desc: "查看错误、事件与发布健康度。" },
  { id: "internal-kb", name: "内部知识库", source: "自定义", tools: 4, enabled: 4, connected: true, desc: "https://kb.internal.example.com/mcp" },
]

export const mcpCatalog = [
  { id: "figma", name: "Figma", tools: 9, desc: "读取设计文件、组件和注释。" },
  { id: "slack", name: "Slack", tools: 14, desc: "搜索频道消息、发送消息。" },
  { id: "jira", name: "Jira", tools: 20, desc: "管理 issue、看板与冲刺。" },
  { id: "gdrive", name: "Google Drive", tools: 8, desc: "搜索与读取云端文档。" },
  { id: "stripe", name: "Stripe", tools: 17, desc: "查询客户、订阅与付款。" },
  { id: "postgres", name: "PostgreSQL", tools: 5, desc: "对只读副本执行查询。" },
  { id: "hubspot", name: "HubSpot", tools: 12, desc: "联系人、公司与交易管道。" },
  { id: "asana", name: "Asana", tools: 10, desc: "任务、项目与里程碑。" },
  { id: "zendesk", name: "Zendesk", tools: 13, desc: "工单查询、回复与分配。" },
]

export const skills = [
  { id: "meeting-notes", name: "会议纪要", on: true, perms: 3, refs: 2, what: "把录音或逐字稿整理成纪要，提取决定与待办，建成飞书任务。", access: ["读取日程", "创建文档", "创建任务"] },
  { id: "weekly-report", name: "周报撰写", on: true, perms: 2, refs: 4, what: "汇总多维表格、任务和群消息里的进展，按模板写周报。", access: ["读取多维表格", "回顾未读消息"] },
  { id: "lead-routing", name: "线索分配", on: true, perms: 2, refs: 1, what: "按地区与行业规则把新线索指派给销售。", access: ["管理多维表格", "识别团队成员"] },
  { id: "invoice-check", name: "发票核对", on: true, perms: 1, refs: 3, what: "比对发票与采购单金额、税号与日期，列出差异。", access: ["读取云文档"] },
  { id: "interview-debrief", name: "面试复盘", on: true, perms: 2, refs: 1, what: "汇总面试官反馈，生成候选人对比表。", access: ["读取文档", "创建文档"] },
  { id: "room-booking", name: "会议室预订", on: true, perms: 1, refs: 0, what: "按人数和设备需求寻找空闲会议室并预订。", access: ["管理日程"] },
  { id: "release-notes", name: "发布说明", on: false, perms: 0, refs: 2, what: "把合并的 PR 归类写成面向用户的发布说明。", access: [] },
  { id: "translation", name: "文档翻译", on: true, perms: 1, refs: 1, what: "中英互译，保留格式并按术语表校对。", access: ["创建文档"] },
  { id: "data-cleanup", name: "数据清洗", on: false, perms: 1, refs: 2, what: "识别并合并多维表格中的重复记录（合并前需审批）。", access: ["管理多维表格"] },
  { id: "oncall-handoff", name: "值班交接", on: true, perms: 2, refs: 0, what: "整理未关闭事项，生成交接单发给下一班。", access: ["创建并跟进任务", "回顾未读消息"] },
]

export type Role = "owner" | "admin" | "member" | "viewer"
export const ROLE_LABEL: Record<Role, string> = { owner: "所有者", admin: "管理员", member: "成员", viewer: "访客" }

export const people: { name: string; email: string; dept: string; role: Role; account: "active" | "disabled" | "none"; ids: number }[] = [
  { name: "陈思远", email: "siyuan.chen@seekmi.ai", dept: "管理层", role: "owner", account: "active", ids: 2 },
  { name: "林晓雨", email: "xiaoyu.lin@seekmi.ai", dept: "销售", role: "admin", account: "active", ids: 2 },
  { name: "周子航", email: "zihang.zhou@seekmi.ai", dept: "研发", role: "admin", account: "active", ids: 3 },
  { name: "王佳琪", email: "jiaqi.wang@seekmi.ai", dept: "财务", role: "member", account: "active", ids: 1 },
  { name: "赵可欣", email: "kexin.zhao@seekmi.ai", dept: "数据", role: "member", account: "active", ids: 1 },
  { name: "李想", email: "xiang.li@seekmi.ai", dept: "研发", role: "member", account: "active", ids: 2 },
  { name: "王一鸣", email: "yiming.wang@seekmi.ai", dept: "研发", role: "member", account: "none", ids: 1 },
  { name: "孙悦", email: "yue.sun@seekmi.ai", dept: "市场", role: "member", account: "active", ids: 1 },
  { name: "Tom Lee", email: "tom.lee@seekmi.ai", dept: "海外", role: "member", account: "active", ids: 2 },
  { name: "吴静", email: "jing.wu@seekmi.ai", dept: "人事", role: "member", account: "disabled", ids: 1 },
  { name: "郑浩", email: "hao.zheng@seekmi.ai", dept: "客服", role: "viewer", account: "active", ids: 1 },
  { name: "何美琳", email: "meilin.he@seekmi.ai", dept: "客服", role: "viewer", account: "none", ids: 1 },
  { name: "冯磊", email: "lei.feng@seekmi.ai", dept: "销售", role: "member", account: "none", ids: 0 },
  { name: "Ava Chen", email: "ava.chen@seekmi.ai", dept: "海外", role: "viewer", account: "active", ids: 1 },
]

export const daily = Array.from({ length: 25 }, (_, i) => {
  const base = [120, 180, 210, 160, 90, 60, 240, 310, 280, 330, 290, 110, 70, 360, 420, 390, 350, 400, 150, 95, 410, 460, 380, 440, 395][i]
  return { date: `10/${i + 1}`, credits: base }
})

export const byModel = [
  { model: "gpt-5.1", credits: 4210 },
  { model: "gpt-5.1-mini", credits: 1630 },
  { model: "gpt-realtime", credits: 780 },
  { model: "whisper-large-v3", credits: 220 },
]

export const plans = [
  { name: "Free", credits: "1,000", tag: "用真实工作试用助手", state: "downgrade", bullets: ["完整助手，全部集成", "后台任务与例行程序", "团队记忆"] },
  { name: "Pro", credits: "10,000", tag: "适合认真干活的团队", state: "current", bullets: ["包含 Free 全部功能", "10 倍月度额度", "优先支持"] },
  { name: "Max", credits: "100,000", tag: "适合重度依赖它的团队", state: "upgrade", bullets: ["包含 Pro 全部功能", "Pro 的 10 倍额度", "优先支持"] },
] as const

export type Scope = "none" | "own" | "all"
export type AskLevel = "ask" | "ask_new" | "ask_third_party" | "auto"
export const ROLES: Role[] = ["owner", "admin", "member", "viewer"]

export const consolePerms: { id: string; label: string; v: Record<Role, boolean> }[] = [
  { id: "tasks:write", label: "创建和管理任务", v: { owner: true, admin: true, member: true, viewer: false } },
  { id: "integrations:write", label: "连接、断开和配置集成", v: { owner: true, admin: true, member: false, viewer: false } },
  { id: "resources:write", label: "安装和授权 MCP", v: { owner: true, admin: true, member: false, viewer: false } },
  { id: "skills:write", label: "启用或关闭技能", v: { owner: true, admin: true, member: false, viewer: false } },
  { id: "people:write", label: "开账号、改角色", v: { owner: true, admin: true, member: false, viewer: false } },
  { id: "models:write", label: "切换模型", v: { owner: true, admin: false, member: false, viewer: false } },
  { id: "billing:write", label: "发起支付或打开账单页面", v: { owner: true, admin: false, member: false, viewer: false } },
]

export const dataPerms: { id: string; label: string; v: Record<Role, Scope> }[] = [
  { id: "artifacts:read", label: "可读取谁的通话逐字稿", v: { owner: "all", admin: "all", member: "own", viewer: "own" } },
  { id: "artifacts:publish", label: "可发布谁的通话逐字稿", v: { owner: "all", admin: "all", member: "own", viewer: "none" } },
  { id: "data:write", label: "可修改谁的记录", v: { owner: "all", admin: "all", member: "own", viewer: "none" } },
  { id: "data:delete", label: "可删除谁的记录", v: { owner: "all", admin: "own", member: "none", viewer: "none" } },
  { id: "memory:recall", label: "可召回谁的记忆", v: { owner: "all", admin: "all", member: "own", viewer: "own" } },
]

export const agentPerms: { id: string; label: string; v: Record<Role, AskLevel> }[] = [
  { id: "mcp:install", label: "在对话中安装并连接 MCP", v: { owner: "ask_third_party", admin: "ask_new", member: "ask", viewer: "ask" } },
  { id: "mcp:tools", label: "在对话中启用已装 MCP 的工具", v: { owner: "auto", admin: "ask_new", member: "ask_new", viewer: "ask" } },
  { id: "message:send", label: "以 Stevin 身份在群里发消息", v: { owner: "auto", admin: "auto", member: "ask", viewer: "ask" } },
  { id: "calendar:write", label: "修改别人的日程", v: { owner: "ask", admin: "ask", member: "ask", viewer: "ask" } },
]

export const ASK_LABEL: Record<AskLevel, string> = { ask: "每次都问", ask_new: "新增才问", ask_third_party: "第三方新增才问", auto: "不用问" }
export const SCOPE_LABEL: Record<Scope, string> = { none: "无", own: "自己", all: "全部" }

export const audit = [
  { who: "陈思远", what: "修改了 管理员 · 可删除谁的记录", to: "自己", at: "今天 13:20" },
  { who: "林晓雨", what: "给 王一鸣 开了账号", to: "", at: "今天 11:05" },
  { who: "周子航", what: "切换了技能 发布说明", to: "已关闭", at: "昨天 18:40" },
  { who: "陈思远", what: "修改了 吴静 的账号状态", to: "已停用", at: "10月22日 09:12" },
  { who: "陈思远", what: "修改了 成员 · 在对话中启用已装 MCP 的工具", to: "新增才问", at: "10月21日 16:48" },
]
