import { tr } from "@/i18n"
import type { Plans } from "@/lib/billing"
import feishuLogo from "@/assets/providers/feishu.png"
import slackLogo from "@/assets/providers/slack.png"
export type TaskStatus = "running" | "review" | "done" | "failed" | "queued" | "cancelled"

export const STATUS_LABEL: Record<TaskStatus, string> = {
  running: tr("进行中"),
  review: tr("待审批"),
  done: tr("已完成"),
  failed: tr("失败"),
  queued: tr("排队中"),
  cancelled: tr("已取消"),
}

export type Task = {
  // A demo row's number, or core's task id.
  id: number | string
  title: string
  status: TaskStatus
  requester: string
  source: string
  day: string
  time: string
  duration: string
  model: string
  goal: string
  steps: string[]
  approval?: string
  approvalNote?: string
  affected?: string[]
  approveLabel?: string
  destructive?: boolean
  result?: string
  // A run of an automation: its id, for 查看自动化.
  automation?: number | string
  // Live only: why it failed, and what this viewer may decide (core's can_approve/can_reject).
  error?: string
  errorNote?: string
  canApprove?: boolean
  canReject?: boolean
  rememberLabel?: string
}

export const tasks: Task[] = [
  { id: 1270, automation: 38, title: tr("整理本周销售线索并同步到多维表格"), status: "failed", requester: tr("自动化 · 线索分配"), source: tr("自动化|来源"), day: tr("今天"), time: "17:17", duration: tr("1 分钟"), model: "gpt-5.1", goal: tr("把本周 CRM 里新增的 42 条线索按地区和意向度整理，写入「销售线索 W43」多维表格。"), steps: [tr("尝试写入销售线索多维表格"), tr("写入失败：403")], result: tr("飞书多维表格「销售线索」返回 403：Stevin 没有这张表的写入权限。") },
  { id: 1286, title: tr("检查 GitHub PR #593"), status: "done", requester: tr("陈思远"), source: tr("GitHub"), day: tr("今天"), time: "15:02", duration: tr("2 分钟"), model: "gpt-5.1", goal: tr("确认 PR #593 的合并状态并整理变更摘要。"), steps: [tr("读取 PR #593"), tr("整理变更摘要")], result: tr("PR #593 已合并，变更摘要已整理。") },
  { id: 1285, title: tr("为 GitHub issue #497 添加标签"), status: "done", requester: tr("陈思远"), source: tr("GitHub"), day: tr("今天"), time: "14:50", duration: tr("1 分钟"), model: "gpt-5.1", goal: tr("为 issue #497 添加 area/console 与 kind/bug 标签。"), steps: [tr("检查 issue #497"), tr("添加两个标签")], result: tr("已为 issue #497 添加两个标签。") },
  { id: 1284, title: tr("整理本周销售线索并同步到多维表格"), status: "running", requester: tr("林晓雨"), source: tr("飞书"), day: tr("今天"), time: "14:32", duration: tr("6 分钟"), model: "gpt-5.1", goal: tr("把本周 CRM 里新增的 42 条线索按地区和意向度整理，写入「销售线索 W43」多维表格。"), steps: [tr("读取 CRM 导出（42 条）"), tr("按地区归类"), tr("评估意向度"), tr("写入多维表格（进行中 28/42）")] },
  { id: 1283, title: tr("删除 Q2 过期的测试日程"), status: "review", requester: tr("周子航"), source: tr("飞书"), day: tr("今天"), time: "14:05", duration: tr("1 分钟"), model: "gpt-5.1", goal: tr("清理 Q2 遗留的 17 个测试日程。"), steps: [tr("查询日历：找到 17 个日程"), tr("等待审批：删除 17 个日程")], approval: tr("删除 17 个日程（calendar.events.delete）"), destructive: true, approveLabel: tr("删除 17 个日程"), affected: [
    tr("4月8日 10:00 · 【测试】接口联调"),
    tr("4月12日 14:30 · 【测试】支付回归"),
    tr("4月16日 09:00 · 【测试】移动端验收"),
    tr("4月21日 15:00 · 【测试】消息推送"),
    tr("4月26日 11:30 · 【测试】权限检查"),
    tr("5月3日 10:00 · 【测试】日历同步"),
    tr("5月7日 16:00 · 【测试】文件上传"),
    tr("5月12日 13:30 · 【测试】登录流程"),
    tr("5月18日 09:30 · 【测试】搜索索引"),
    tr("5月22日 14:00 · 【测试】审批通知"),
    tr("5月27日 11:00 · 【测试】账号回收"),
    tr("6月2日 10:30 · 【测试】表格导入"),
    tr("6月8日 15:30 · 【测试】数据导出"),
    tr("6月13日 09:00 · 【测试】机器人提醒"),
    tr("6月17日 14:30 · 【测试】会议室预订"),
    tr("6月23日 16:00 · 【测试】周报生成"),
    tr("6月29日 10:00 · 【测试】Webhook 重试"),
  ] },
  { id: 1282, title: tr("给新入职的 3 位同事开通账号"), status: "review", requester: tr("陈思远"), source: tr("控制台"), day: tr("今天"), time: "13:48", duration: tr("2 分钟"), model: "gpt-5.1", goal: tr("为王一鸣、赵可欣、李想开通控制台账号，并在飞书私信发送临时密码。"), steps: [tr("核对通讯录：3 人均已同步"), tr("等待审批：开通 3 个账号")], approval: tr("开通 3 个账号并发送临时密码（people.provision）"), approveLabel: tr("开通 3 个账号"), affected: ["王一鸣 · wangyiming@kuei.cn", "赵可欣 · zhaokexin@kuei.cn", "李想 · lixiang@kuei.cn"] },
  { id: 1281, title: tr("汇总昨天客服群的未读消息"), status: "done", requester: tr("林晓雨"), source: tr("实时对话"), day: tr("今天"), time: "11:20", duration: tr("3 分钟"), model: "gpt-5.1-mini", goal: tr("我离开期间客服群聊了什么？"), steps: [tr("读取 214 条未读"), tr("按话题聚类"), tr("生成速览")], result: tr("共 214 条消息，主要 3 个话题：退款流程变更（58 条）、iOS 18 登录问题（41 条）、周五团建（23 条）。已把速览发到你的飞书私信。") },
  { id: 1279, title: tr("核对 9 月供应商发票金额"), status: "failed", requester: tr("王佳琪"), source: tr("飞书"), day: tr("今天"), time: "09:41", duration: tr("2 分钟"), model: "gpt-5.1", goal: tr("核对 9 月 36 张供应商发票与采购单的金额是否一致。"), steps: [tr("读取发票文件夹"), tr("无法访问「财务/2026-09」：缺少 drive.read 权限")], result: tr("没有执行成功，什么都没做。缺少云文档读取权限，请在「权限」页给成员开启 data:read。") },
  { id: 1280, automation: 41, title: tr("每日站会纪要"), status: "done", requester: tr("自动化 · 每日站会"), source: tr("自动化|来源"), day: tr("10月23日"), time: "10:00", duration: tr("4 分钟"), model: "gpt-5.1-mini", goal: tr("根据站会录音生成纪要并发到研发群。"), steps: [tr("转写录音（18 分钟）"), tr("提取待办 7 项"), tr("发送到「研发群」")], result: tr("纪要已发送，7 项待办已建为飞书任务并指派。") },
  { id: 1278, automation: 40, title: tr("生成 W43 周报草稿"), status: "done", requester: tr("自动化 · 周报"), source: tr("自动化|来源"), day: tr("10月23日"), time: "09:00", duration: tr("4 分钟"), model: "gpt-5.1", goal: tr("汇总本周各项目进展生成周报草稿。"), steps: [tr("整理周报素材"), tr("生成 W43 周报草稿")], result: tr("周报草稿已生成，等待审阅。") },
  { id: 1277, title: tr("把产品需求文档移进知识库"), status: "done", requester: tr("周子航"), source: tr("飞书"), day: tr("昨天"), time: "18:12", duration: tr("5 分钟"), model: "gpt-5.1", goal: tr("把 12 篇 PRD 移到「产品/需求」知识库并整理目录。"), steps: [tr("找到 12 篇文档"), tr("新建 3 个目录"), tr("移动 12 篇文档")], result: tr("12 篇文档已移入知识库，按「增长 / 支付 / 平台」分了 3 个目录。") },
  { id: 1276, title: tr("预订周四下午的大会议室"), status: "done", requester: tr("陈思远"), source: tr("实时对话"), day: tr("昨天"), time: "16:30", duration: tr("1 分钟"), model: "gpt-5.1-mini", goal: tr("周四 14:00–16:00 订一个能坐 12 人的会议室。"), steps: [tr("查询空闲会议室"), tr("预订「长城厅」")], result: tr("已预订长城厅（12 人，带投屏），周四 14:00–16:00。") },
  { id: 1275, title: tr("统计 10 月活跃用户留存"), status: "done", requester: tr("赵可欣"), source: tr("控制台"), day: tr("昨天"), time: "15:02", duration: tr("8 分钟"), model: "gpt-5.1", goal: tr("计算 10 月新用户第 1/7/14 日留存。"), steps: [tr("读取埋点表"), tr("运行 Python 计算"), tr("生成图表")], result: tr("D1 留存 41.2%，D7 22.8%，D14 17.5%；D7 比 9 月提升 2.1 个百分点。") },
  { id: 1274, title: tr("回复 GitHub issue #482"), status: "cancelled", requester: tr("李想"), source: tr("飞书"), day: tr("昨天"), time: "11:47", duration: "—", model: "gpt-5.1", goal: tr("起草对 issue #482 的回复。"), steps: [tr("已取消")] },
  { id: 1273, title: tr("整理面试反馈"), status: "done", requester: tr("王佳琪"), source: tr("飞书"), day: tr("10月22日"), time: "17:20", duration: tr("3 分钟"), model: "gpt-5.1-mini", goal: tr("汇总 5 位面试官对候选人的反馈。"), steps: [tr("读取 5 份反馈"), tr("生成对比表")], result: tr("对比表已写入「招聘/前端工程师」文档。") },
  { id: 1272, title: tr("清理重复的客户记录"), status: "failed", requester: tr("林晓雨"), source: tr("控制台"), day: tr("10月22日"), time: "10:05", duration: tr("1 分钟"), model: "gpt-5.1", goal: tr("合并多维表格里重复的客户记录。"), steps: [tr("识别 23 组重复"), tr("审批被拒绝")], result: tr("审批被拒绝，什么都没做。") },
  { id: 1271, title: tr("翻译发布说明到英文"), status: "done", requester: tr("赵可欣"), source: tr("飞书"), day: tr("10月21日"), time: "14:44", duration: tr("2 分钟"), model: "gpt-5.1-mini", goal: tr("把 v3.8 发布说明翻译成英文。"), steps: [tr("翻译"), tr("术语校对")], result: tr("英文版已附在原文档末尾。") },
]

export const checklist = [
  { key: tr("连接飞书或 Lark"), href: "#integrations", done: true },
  { key: tr("设置登录密码"), settings: "account" as const, done: true },
  { key: tr("邀请团队成员"), href: "#people", done: true },
  { key: tr("关联你的聊天账号"), settings: "identities" as const, done: true },
  { key: tr("检查并配置访问权限"), href: "#permissions", done: false },
  { key: tr("选择并安装 MCP 服务"), href: "#mcps", done: false },
]

// Earlier in the same call: shown above the replayed turns in the transcript view, so the
// record is long enough to scroll.
export const earlierTranscript = [
  { who: "you", text: tr("早，今天有什么要我先处理的吗？"), at: "14:38:12" },
  { who: "assistant", text: tr("有三件：两份合同等你审批，一个客户投诉还没回复，还有周五团建的预算要确认。"), at: "14:38:15" },
  { who: "you", text: tr("投诉那个先帮我起草一个回复，语气客气一点。"), at: "14:38:40" },
  { who: "work", text: tr("起草给「华东物流」的投诉回复"), at: "14:38:41" },
  { who: "assistant", text: tr("草稿放在你的飞书私信里了：先道歉，再说明原因和补偿方案，你看一下再发。"), at: "14:38:52" },
  { who: "you", text: tr("好。团建预算是多少？"), at: "14:39:30" },
  { who: "assistant", text: tr("人均 300 元，一共 24 人，7200 元，比上次多 1200，主要是场地费涨了。"), at: "14:39:33" },
  { who: "you", text: tr("可以，就按这个。"), at: "14:40:05" },
  { who: "work", text: tr("在审批里同意「周五团建预算」"), at: "14:40:06" },
  { who: "assistant", text: tr("好，已经在审批里同意了。"), at: "14:40:08" },
] as const

export const transcript = [
  { who: "you", text: tr("帮我看看今天下午还有哪些会。"), at: "14:41:03" },
  { who: "assistant", text: tr("下午有两个：15:00 和设计组的评审，在长城厅；16:30 是和客户的周会，线上。"), at: "14:41:06" },
  { who: "you", text: tr("把 16:30 那个推到明天同一时间，然后通知一下参会的人。"), at: "14:41:20" },
  { who: "work", text: tr("改期「客户周会」到 10月26日 16:30 并通知 4 位参会人"), at: "14:41:22" },
  { who: "assistant", text: tr("好，这个需要你确认一下：把客户周会改到明天 16:30，并给 4 位参会人发通知。"), at: "14:41:23" },
  { who: "you", text: tr("另外把今天客服群的未读也总结给我。"), at: "14:41:41" },
  { who: "work", text: tr("汇总「客服群」今天的 214 条未读消息"), at: "14:41:42" },
  { who: "assistant", text: tr("在处理了，结果出来我念给你。"), at: "14:41:43" },
] as const

export const liveAsks = [
  { title: tr("改期「客户周会」"), detail: tr("从 今天 16:30 改到 10月26日 16:30，并给林晓雨、周子航、陈思远、Tom Lee 发送通知。"), tool: "calendar.events.update", summary: tr("请确认：把客户周会改到明天 16:30，并通知参会人。"), confirmLabel: tr("确认改期") },
  { title: tr("删除「Q2 测试日程」17 个"), detail: tr("删除 4 月–6 月标记为「测试」的 17 个日程。删除不可撤销。"), tool: "calendar.events.delete", summary: tr("请确认：删除 17 个 Q2 测试日程，此操作不可撤销。"), confirmLabel: tr("确认删除") },
  { title: tr("在研发群发送消息"), detail: tr("「16:30 的客户周会改到明天同一时间，请留意新邀请。」"), tool: "im.message.send", summary: tr("请确认：向研发群发送下面这条会议改期通知。"), confirmLabel: tr("确认发送") },
]

export type TriggerKind = "schedule" | "base" | "github" | "webhook"
export const TRIGGER_LABEL: Record<TriggerKind, string> = { schedule: tr("按时间"), base: tr("多维表格"), github: "GitHub", webhook: "Webhook" }

// A schedule is kept as fields, not as its sentence: the sentence (每周五 09:00) is drawn from
// them in the reader's language. Days are 1 (Monday) to 7 (Sunday).
export type Freq = "daily" | "weekdays" | "weekly" | "monthly"
export type Schedule = { freq: Freq; days: number[]; date: number; time: string }
export const DAY_LABEL = [tr("一"), tr("二"), tr("三"), tr("四"), tr("五"), tr("六"), tr("日")]
export const scheduleText = (w: Schedule) =>
  w.freq === "daily" ? tr("每天 {0}", [w.time]) : w.freq === "weekdays" ? tr("工作日 {0}", [w.time])
    : w.freq === "monthly" ? tr("每月 {0} 日 {1}", [w.date, w.time]) : tr("每周{0} {1}", [w.days.map((d) => DAY_LABEL[d - 1]).join(tr("、")), w.time])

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
  when?: Schedule
  // Triggers after the first (any one of them runs it); the first is trigger / rule / when.
  more?: Trigger[]
  // 设置: whose Feishu access it runs with, the integrations and MCP servers it may use (ids;
  // an MCP server's with "mcp:"), who hears when a run finishes, and the two advanced switches.
  runAs?: "owner" | "stevin"
  tools?: string[]
  notify?: Notify[]
  queue?: boolean
  memory?: boolean
}

export type Notify = { to: string; when: "always" | "failed" }

// One trigger: its kind, the rule as written, and for a schedule its fields.
export type Trigger = { trigger: TriggerKind; rule: string; when?: Schedule }
export const triggersOf = (a: Automation): Trigger[] => [{ trigger: a.trigger, rule: a.rule, when: a.when }, ...(a.more ?? [])]
export const triggerText = (t: Trigger) => (t.trigger === "schedule" && t.when ? scheduleText(t.when) : t.rule)

// The trigger's line: a schedule's sentence, or the rule as written (the table and event, the
// repository event, the webhook's address).
export const ruleText = (a: Automation) => triggerText(a)

export const automations: Automation[] = [
  { id: 41, name: tr("每日站会纪要"), trigger: "schedule", rule: "", when: { freq: "weekdays", days: [1], date: 1, time: "10:00" }, enabled: true, last: tr("10月23日 {0}", ["10:00"]), lastOk: true, runs7d: 5, owner: tr("周子航"), goal: tr("转写站会录音，提取待办并发到研发群。") },
  { id: 40, name: tr("周报草稿"), trigger: "schedule", rule: "", when: { freq: "weekly", days: [5], date: 1, time: "09:00" }, enabled: true, last: tr("10月23日 {0}", ["09:00"]), lastOk: true, runs7d: 1, owner: tr("林晓雨"), goal: tr("汇总各项目进展，写成周报草稿发给我审阅。"), more: [{ trigger: "base", rule: tr("「项目周报素材」新增记录") }], tools: ["feishu", "mcp:linear", "mcp:notion"], notify: [{ to: tr("林晓雨"), when: "always" }] },
  { id: 39, name: tr("新线索自动分配"), trigger: "base", rule: tr("「销售线索」新增记录"), enabled: true, last: tr("今天 {0}", ["12:06"]), lastOk: true, runs7d: 63, owner: tr("林晓雨"), goal: tr("按地区把新线索指派给对应销售，并在飞书提醒。") },
  { id: 38, name: tr("销售线索同步"), trigger: "base", rule: tr("「销售线索」新增记录"), enabled: true, last: tr("今天 {0}", ["17:17"]), lastOk: false, runs7d: 18, owner: tr("李想"), goal: tr("把本周 CRM 里新增的 42 条线索按地区和意向度整理，写入「销售线索 W43」多维表格。") },
  { id: 37, name: tr("工单升级提醒"), trigger: "webhook", rule: "POST /hooks/a8f3…", enabled: true, last: tr("今天 {0}", ["10:19"]), lastOk: true, runs7d: 9, owner: tr("王佳琪"), goal: tr("收到 P1 工单时在客服群 @ 值班人。") },
  { id: 36, name: tr("月初对账提醒"), trigger: "schedule", rule: "", when: { freq: "monthly", days: [1], date: 1, time: "09:30" }, enabled: true, last: tr("10月1日 {0}", ["09:30"]), lastOk: true, runs7d: 0, owner: tr("王佳琪"), goal: tr("提醒财务开始对账，附上上月的发票清单。") },
  { id: 35, name: tr("Issue 自动打标签"), trigger: "github", rule: tr("新 issue 创建"), enabled: false, last: tr("尚未运行"), lastOk: true, runs7d: 0, owner: tr("李想"), goal: tr("根据 issue 内容打上 area/* 与 kind/* 标签。") },
  { id: 34, name: tr("周末值班交接"), trigger: "schedule", rule: "", when: { freq: "weekly", days: [5], date: 1, time: "18:00" }, enabled: false, last: tr("10月23日 {0}", ["18:00"]), lastOk: true, runs7d: 0, owner: tr("陈思远"), goal: tr("把本周未关闭的事项整理给周末值班的同事。") },
]

// 可添加: automation templates the workspace can add (demo data until a template endpoint exists).
// Added ones start off, so someone checks the triggers and recipients first.
export const automationCatalog: (Pick<Automation, "name" | "trigger" | "rule" | "when" | "goal"> & { key: string })[] = [
  { key: "meeting-minutes", name: tr("会后整理纪要"), trigger: "schedule", rule: "", when: { freq: "weekdays", days: [1], date: 1, time: "18:00" }, goal: tr("把当天的会议逐字稿整理成纪要，待办发给负责人。") },
  { key: "okr-weekly", name: tr("OKR 周度跟进"), trigger: "schedule", rule: "", when: { freq: "weekly", days: [1], date: 1, time: "10:00" }, goal: tr("汇总各人 OKR 进度，提醒落后的项。") },
  { key: "contract-intake", name: tr("新合同初审"), trigger: "base", rule: tr("「合同台账」新增记录"), goal: tr("对照公司模板标出新合同里的风险条款，发给法务。") },
  { key: "release-notify", name: tr("发版通知"), trigger: "github", rule: tr("发布新的 release"), goal: tr("把 release 说明改写成面向客户的更新通知，发到客户群。") },
  { key: "alert-digest", name: tr("告警汇总"), trigger: "webhook", rule: "POST /hooks/…", goal: tr("收到监控告警时合并同类项，在值班群里同步一次。") },
]

export type LibItem = {
  id: number
  name: string
  kind: string
  owner: string
  size: string
  created: string
  parts?: number
  summary?: string
}

export const library: LibItem[] = [
  { id: 1, name: tr("客户周会 · 星河科技"), kind: tr("逐字稿"), owner: tr("林晓雨"), size: tr("38 分钟"), created: tr("今天 11:02"), parts: 5 },
  { id: 2, name: tr("W43 销售线索汇总.xlsx"), kind: tr("文件"), owner: tr("林晓雨"), size: "84 KB", created: tr("今天 10:47") },
  { id: 3, name: tr("研发站会 10-25"), kind: tr("逐字稿"), owner: tr("周子航"), size: tr("18 分钟"), created: tr("今天 10:00"), parts: 3 },
  { id: 4, name: tr("10月留存分析.png"), kind: tr("文件"), owner: tr("赵可欣"), size: "212 KB", created: tr("昨天 15:10") },
  { id: 5, name: "retention_oct.py", kind: tr("文件"), owner: tr("赵可欣"), size: "3.2 KB", created: tr("昨天 15:08") },
  { id: 6, name: tr("设计评审 · 结账流程"), kind: tr("逐字稿"), owner: tr("陈思远"), size: tr("52 分钟"), created: tr("昨天 14:00"), parts: 7 },
  { id: 7, name: tr("面试 · 前端工程师 · 候选人 B"), kind: tr("逐字稿"), owner: tr("王佳琪"), size: tr("45 分钟"), created: tr("10月22日 16:00"), parts: 6 },
  { id: 8, name: tr("面试反馈对比.md"), kind: tr("文件"), owner: tr("王佳琪"), size: "6.1 KB", created: tr("10月22日 17:22") },
  { id: 9, name: "v3.8 release notes (EN).md", kind: tr("文件"), owner: tr("赵可欣"), size: "4.8 KB", created: tr("10月21日 14:46") },
  { id: 10, name: tr("供应商电话 · 华东物流"), kind: tr("逐字稿"), owner: tr("王佳琪"), size: tr("12 分钟"), created: tr("10月20日 10:31"), parts: 2 },
  { id: 11, name: tr("季度复盘 · Q3"), kind: tr("逐字稿"), owner: tr("周子航"), size: tr("1 小时 24 分"), created: tr("10月18日 15:00"), parts: 11 },
  { id: 12, name: "invoice_check_sep.csv", kind: tr("文件"), owner: tr("王佳琪"), size: "18 KB", created: tr("10月17日 09:12") },
]

export const transcriptPreview = [
  { who: tr("林晓雨"), at: "00:00", text: tr("那我们开始吧，今天主要过一下 11 月的上线计划。") },
  { who: tr("张总（星河）"), at: "00:12", text: tr("好的。我们这边最关心的还是数据迁移的窗口期。") },
  { who: tr("林晓雨"), at: "00:31", text: tr("迁移我们建议放在 11 月 8 号凌晨，预计 3 个小时，期间只读。") },
  { who: tr("张总（星河）"), at: "01:05", text: tr("3 个小时可以接受。回滚方案有吗？") },
  { who: tr("林晓雨"), at: "01:14", text: tr("有，全量快照加增量日志，回滚 20 分钟以内。文档会后发您。") },
  { who: tr("张总（星河）"), at: "02:00", text: tr("销售团队需要在周三前确认最终的客户名单。") },
  { who: tr("林晓雨"), at: "02:30", text: tr("我会把责任人和截止时间一起整理进会议纪要。") },
  { who: tr("张总（星河）"), at: "03:00", text: tr("上线前请再检查一次移动端和英文版本。") },
  { who: tr("林晓雨"), at: "03:30", text: tr("我们会安排两轮验证，并单独记录发现的问题。") },
  { who: tr("张总（星河）"), at: "04:00", text: tr("如果迁移期间出现异常，先暂停写入并通知值班同事。") },
  { who: tr("林晓雨"), at: "04:30", text: tr("好的，我把这项加入上线检查清单。") },
  { who: tr("张总（星河）"), at: "05:00", text: tr("客户培训材料也需要在本周完成。") },
  { who: tr("林晓雨"), at: "05:30", text: tr("培训材料会包含操作步骤、常见问题和反馈入口。") },
  { who: tr("张总（星河）"), at: "06:00", text: tr("下周我们再看一次试用团队的反馈。") },
  { who: tr("林晓雨"), at: "06:30", text: tr("我会提前汇总反馈，并区分阻塞问题和改进建议。") },
  { who: tr("张总（星河）"), at: "07:00", text: tr("今天没有其他问题了，谢谢大家。") },
  { who: tr("林晓雨"), at: "07:30", text: tr("会后我会发送纪要和待办链接。") },
]

export type Integration = {
  id: string
  name: string
  desc: string
  short?: string
  status: "connected" | "off" | "error" | "deprecated"
  caps: number
  icon: "message" | "git" | "chart" | "book" | "code" | "package"
  logo?: string
  appId?: string
  issue?: { summary: string; since: string }
  lastUsed?: string
}

export const integrations: Integration[] = [
  { id: "slack", name: "Slack", short: tr("在 Slack 里和 Stevin 对话、交办工作"), desc: tr("连接 Slack，在团队平时沟通的地方使用 Stevin。私聊 Stevin 或在频道里 @ 它，它会读取对话上下文并直接回复。"), status: "off", caps: 9, icon: "message", logo: slackLogo },
  { id: "feishu", name: tr("飞书"), short: tr("在飞书里和 Stevin 对话、交办工作"), desc: tr("连接飞书，在团队平时沟通的地方使用 Stevin。私聊 Stevin 或在群里 @ 它，它会读取对话的上下文并直接回复，帮你更快推进工作。"), status: "connected", caps: 9, icon: "message", logo: feishuLogo, appId: "cli_a5f2…9c1e", lastUsed: tr("今天 {0}", ["14:32"]) },
  { id: "lark", name: "Lark", short: tr("在 Lark 里和 Stevin 对话、交办工作"), desc: tr("连接 Lark，在团队平时沟通的地方使用 Stevin。私聊 Stevin 或在群里 @ 它，它会读取对话的上下文并直接回复，帮你更快推进工作。同一时间只能连接飞书或 Lark 中的一个。"), status: "off", caps: 9, icon: "message", logo: feishuLogo },
  { id: "github", name: "GitHub", short: tr("处理 issue 和 PR，查阅仓库内容"), desc: tr("连接 GitHub 账号，让 Stevin 在各处都能用到你的仓库。"), status: "connected", caps: 4, icon: "git", appId: "Iv1.9a6b…d4f2", lastUsed: tr("今天 {0}", ["15:02"]) },
  { id: "langfuse", name: "Langfuse", desc: tr("查看 Stevin 的运行记录并写入评估分数。"), status: "error", caps: 2, icon: "chart", appId: "pk-lf-82a4…b901", issue: { summary: tr("「写入评估分数」的授权已被撤销，Stevin 现在只能读取运行记录，不能给运行打分。"), since: tr("今天 09:12") } },
  { id: "code_exec", name: tr("代码执行"), short: tr("运行 Python 代码处理数据与计算"), desc: tr("让助手写一段简短的 Python 程序，对已拿到的数据做计算——汇总、关联、排序、生成文件。运行时没有网络。"), status: "connected", caps: 1, icon: "code", lastUsed: tr("今天 {0}", ["08:05"]) },
  { id: "code_packages", name: tr("安装 Python 包"), short: tr("在代码沙箱中安装 Python 软件包"), desc: tr("程序缺少某个库时，把预编译的 wheel 安装进代码沙箱，只在那一次运行可用。"), status: "off", caps: 1, icon: "package" },
  { id: "notion", name: "Notion", desc: tr("已弃用——请改到 MCP 页面安装 Notion。已有连接在断开前可继续使用。"), status: "deprecated", caps: 3, icon: "book", appId: "ntn_8f40…a12b" },
]

export type DemoMcp = {
  id: string
  name: string
  source: string
  tools: number
  enabled: number
  connected: boolean
  desc: string
  homepage?: string
  credential?: string
  needs_credential?: boolean
  auth?: { fields: { name: string; label: string; stage?: string }[]; guide_url?: string } | null
}

export type DemoMcpTool = { name: string; label: string; desc: string; access: "read" | "write" | "delete"; confirm: boolean }

const demoMcpTool = (name: string, label: string, access: DemoMcpTool["access"]): DemoMcpTool => ({
  name,
  label: tr(label),
  desc: tr(access === "read" ? "读取相关资源和详细信息。" : access === "write" ? "修改数据前需要确认。" : "删除操作不可撤销，需要确认。"),
  access,
  confirm: access !== "read",
})

export const demoMcpTools: Record<string, DemoMcpTool[]> = {
  linear: [
    demoMcpTool("search_issues", "搜索 issue", "read"),
    demoMcpTool("get_issue", "读取 issue", "read"),
    demoMcpTool("list_projects", "列出项目", "read"),
    demoMcpTool("list_cycles", "列出周期", "read"),
    demoMcpTool("create_issue", "创建 issue", "write"),
    demoMcpTool("update_issue", "更新 issue", "write"),
    demoMcpTool("comment_issue", "评论 issue", "write"),
    demoMcpTool("delete_issue", "删除 issue", "delete"),
    demoMcpTool("delete_project", "删除 project", "delete"),
  ],
  notion: [
    demoMcpTool("search_pages", "搜索页面", "read"),
    demoMcpTool("get_page", "读取页面", "read"),
    demoMcpTool("list_databases", "列出数据库", "read"),
    demoMcpTool("create_page", "创建页面", "write"),
    demoMcpTool("update_page", "更新页面", "write"),
    demoMcpTool("append_blocks", "追加内容块", "write"),
    demoMcpTool("delete_page", "删除页面", "delete"),
  ],
  sentry: [
    demoMcpTool("search_issues", "搜索问题", "read"),
    demoMcpTool("get_issue", "读取问题", "read"),
    demoMcpTool("search_events", "搜索事件", "read"),
    demoMcpTool("list_releases", "列出版本", "read"),
    demoMcpTool("list_projects", "列出项目", "read"),
  ],
  "internal-kb": [
    demoMcpTool("search_articles", "搜索文章", "read"),
    demoMcpTool("get_article", "读取文章", "read"),
    demoMcpTool("list_collections", "列出知识库", "read"),
    demoMcpTool("get_metadata", "读取元数据", "read"),
  ],
  figma: [
    demoMcpTool("get_file", "读取 Figma 文件", "read"),
    demoMcpTool("get_components", "获取组件", "read"),
    demoMcpTool("get_comments", "获取评论", "read"),
    demoMcpTool("export_images", "导出图片", "read"),
    demoMcpTool("post_comment", "发布评论", "write"),
  ],
  slack: [
    demoMcpTool("search_messages", "搜索消息", "read"),
    demoMcpTool("list_channels", "列出频道", "read"),
    demoMcpTool("get_thread", "读取线程", "read"),
    demoMcpTool("get_member", "读取成员", "read"),
    demoMcpTool("post_message", "发送消息", "write"),
    demoMcpTool("add_reaction", "添加回应", "write"),
  ],
  gdrive: [
    demoMcpTool("search_files", "搜索文件", "read"),
    demoMcpTool("get_file", "读取文件", "read"),
    demoMcpTool("list_folders", "列出文件夹", "read"),
    demoMcpTool("export_file", "导出文件", "read"),
    demoMcpTool("create_file", "创建文件", "write"),
    demoMcpTool("update_file", "更新文件", "write"),
  ],
  postgres: [
    demoMcpTool("list_schemas", "列出 schema", "read"),
    demoMcpTool("list_tables", "列出表", "read"),
    demoMcpTool("describe_table", "描述表结构", "read"),
    demoMcpTool("run_query", "执行查询", "read"),
    demoMcpTool("explain_query", "解释查询", "read"),
  ],
}

export const mcpInstalled: DemoMcp[] = [
  { id: "linear", name: "Linear", source: tr("托管"), tools: demoMcpTools.linear.length, enabled: 7, connected: true, desc: tr("查询和创建 issue、管理项目与周期。"), homepage: "https://linear.app", credential: "lin@stevin.ai", needs_credential: true, auth: { fields: [], guide_url: "https://linear.app/developers/mcp" } },
  { id: "notion", name: "Notion", source: tr("托管"), tools: demoMcpTools.notion.length, enabled: 6, connected: true, desc: tr("读写页面与数据库。"), homepage: "https://notion.so", credential: "lin@stevin.ai", needs_credential: true, auth: { fields: [], guide_url: "https://developers.notion.com/" } },
  { id: "sentry", name: "Sentry", source: tr("托管"), tools: demoMcpTools.sentry.length, enabled: 0, connected: false, desc: tr("查看错误、事件与发布健康度。"), homepage: "https://sentry.io", needs_credential: true, auth: { fields: [{ name: "token", label: tr("令牌"), stage: "account" }], guide_url: "https://docs.sentry.io/" } },
  { id: "internal-kb", name: tr("内部知识库"), source: tr("自定义"), tools: demoMcpTools["internal-kb"].length, enabled: 4, connected: true, desc: "https://kb.internal.example.com/mcp", homepage: "https://kb.internal.example.com", credential: "Stevin service", needs_credential: false, auth: null },
]

export const mcpCatalog: Omit<DemoMcp, "source" | "enabled" | "connected">[] = [
  { id: "notion", name: "Notion", tools: demoMcpTools.notion.length, desc: tr("读写页面与数据库。"), homepage: "https://notion.so", needs_credential: true, auth: { fields: [], guide_url: "https://developers.notion.com/" } },
  { id: "linear", name: "Linear", tools: demoMcpTools.linear.length, desc: tr("查询和创建 issue、管理项目与周期。"), homepage: "https://linear.app", needs_credential: true, auth: { fields: [], guide_url: "https://linear.app/developers/mcp" } },
  { id: "figma", name: "Figma", tools: demoMcpTools.figma.length, desc: tr("读取设计文件、组件和注释。"), homepage: "https://figma.com", needs_credential: true, auth: { fields: [], guide_url: "https://help.figma.com/" } },
  { id: "slack", name: "Slack", tools: demoMcpTools.slack.length, desc: tr("搜索频道消息、发送消息。"), homepage: "https://slack.com", needs_credential: true, auth: { fields: [], guide_url: "https://api.slack.com/" } },
  { id: "gdrive", name: "Google Drive", tools: demoMcpTools.gdrive.length, desc: tr("搜索与读取云端文档。"), homepage: "https://drive.google.com", needs_credential: true, auth: { fields: [], guide_url: "https://developers.google.com/drive" } },
  { id: "postgres", name: "PostgreSQL", tools: demoMcpTools.postgres.length, desc: tr("对只读副本执行查询。"), needs_credential: true, auth: { fields: [{ name: "connection_string", label: tr("连接字符串"), stage: "account" }] } },
]

export type DemoSkill = { id: string; name: string; title?: string; on: boolean; perms: number; refs: number; what: string; access: string[]; section?: "team" | "mine" | "others"; owner?: string; team?: boolean }
export const skills: DemoSkill[] = [
  { id: "meeting-notes", name: "meeting-notes", title: tr("会议纪要"), on: true, perms: 3, refs: 2, what: tr("把录音或逐字稿整理成纪要，提取决定与待办，建成飞书任务。"), access: [tr("读取日程"), tr("创建文档"), tr("创建任务")] },
  { id: "weekly-report", name: "weekly-report", title: tr("周报撰写"), on: true, perms: 2, refs: 4, what: tr("汇总多维表格、任务和群消息里的进展，按模板写周报。"), access: [tr("读取多维表格"), tr("回顾未读消息")] },
  { id: "lead-routing", name: "lead-routing", title: tr("线索分配"), on: true, perms: 2, refs: 1, what: tr("按地区与行业规则把新线索指派给销售。"), access: [tr("管理多维表格"), tr("识别团队成员")] },
  { id: "invoice-check", name: "invoice-check", title: tr("发票核对"), on: true, perms: 1, refs: 3, what: tr("比对发票与采购单金额、税号与日期，列出差异。"), access: [tr("读取云文档")] },
  { id: "interview-debrief", name: "interview-debrief", title: tr("面试复盘"), on: true, perms: 2, refs: 1, what: tr("汇总面试官反馈，生成候选人对比表。"), access: [tr("读取文档"), tr("创建文档")] },
  { id: "room-booking", name: "room-booking", title: tr("会议室预订"), on: true, perms: 1, refs: 0, what: tr("按人数和设备需求寻找空闲会议室并预订。"), access: [tr("管理日程")] },
  { id: "release-notes", name: "release-notes", on: false, perms: 0, refs: 2, what: tr("把合并的 PR 归类写成面向用户的发布说明。"), access: [] },
  { id: "translation", name: "translation", title: tr("文档翻译"), on: true, perms: 1, refs: 1, what: tr("中英互译，保留格式并按术语表校对。"), access: [tr("创建文档")] },
  { id: "data-cleanup", name: "data-cleanup", title: tr("数据清洗"), on: false, perms: 1, refs: 2, what: tr("识别并合并多维表格中的重复记录（合并前需审批）。"), access: [tr("管理多维表格")] },
  { id: "oncall-handoff", name: "oncall-handoff", title: tr("值班交接"), on: true, perms: 2, refs: 0, what: tr("整理未关闭事项，生成交接单发给下一班。"), access: [tr("创建并跟进任务"), tr("回顾未读消息")] },
  { id: "contract-review", name: "contract-review", title: tr("合同审阅"), on: true, perms: 1, refs: 3, what: tr("对照公司模板标出合同里的风险条款，给出修改建议。"), access: [tr("读取云文档")] },
  { id: "okr-check", name: "okr-check", title: tr("OKR 跟进"), on: true, perms: 2, refs: 1, what: tr("每周汇总各人 OKR 进度，提醒落后的项。"), access: [tr("读取多维表格"), tr("回顾未读消息")] },
  { id: "expense-audit", name: "expense-audit", title: tr("报销初审"), on: false, perms: 1, refs: 2, what: tr("核对报销单和发票，标出超标和缺票的条目。"), access: [tr("读取云文档")] },
  { id: "customer-faq", name: "customer-faq", title: tr("客服答疑"), on: true, perms: 1, refs: 4, what: tr("按知识库回答客户的常见问题，答不了的转人工。"), access: [tr("读取云文档")] },
  { id: "event-recap", name: "event-recap", title: tr("活动复盘"), on: true, perms: 2, refs: 1, what: tr("汇总活动数据和反馈，写成复盘文档。"), access: [tr("读取多维表格"), tr("创建文档")] },
  { id: "personal-inbox", name: "personal-inbox", title: tr("收件箱清理"), on: true, perms: 1, refs: 0, what: tr("归纳当天未读消息并整理成待办。"), access: [tr("回顾未读消息")], section: "mine" },
  { id: "travel-brief", name: "travel-brief", title: tr("差旅准备"), on: false, perms: 2, refs: 1, what: tr("整理行程、会议和酒店信息，生成出行清单。"), access: [tr("读取日程"), tr("读取云文档")], section: "mine" },
  { id: "feedback-synthesis", name: "feedback-synthesis", title: tr("反馈归纳"), on: true, perms: 1, refs: 2, what: tr("汇总客户反馈并提取改进建议。"), access: [tr("读取云文档")], section: "mine" },
  { id: "pipeline-watch", name: "pipeline-watch", title: tr("销售机会提醒"), on: true, perms: 2, refs: 1, what: tr("跟进重点销售机会，在阶段变化时提醒负责人。"), access: [tr("读取多维表格"), tr("识别团队成员")], section: "others", owner: "xiaoyu.lin@seekmi.ai" },
  { id: "budget-variance", name: "budget-variance", title: tr("预算差异检查"), on: false, perms: 1, refs: 2, what: tr("检查部门预算与实际支出的差异并标记异常。"), access: [tr("读取云文档")], section: "others", owner: "jiaqi.wang@seekmi.ai" },
  { id: "customer-voice", name: "customer-voice", title: tr("客户声音"), on: true, perms: 1, refs: 3, what: tr("汇总客服对话中的重复问题与客户建议。"), access: [tr("回顾未读消息")], section: "others", owner: "tom.lee@seekmi.ai" },
]

export type Role = "owner" | "admin" | "member" | "viewer"
export const ROLES: Role[] = ["owner", "admin", "member", "viewer"]
export const ROLE_LABEL: Record<Role, string> = { owner: tr("所有者"), admin: tr("管理员"), member: tr("成员|角色"), viewer: tr("访客") }

export const people: { name: string; email: string; dept: string; role: Role; account: "active" | "disabled" | "none" | "invited"; ids: number; channels?: { id: string; account: string }[] }[] = [
  { name: tr("陈思远"), email: "siyuan.chen@seekmi.ai", dept: tr("管理层"), role: "owner", account: "active", ids: 2 },
  { name: tr("林晓雨"), email: "xiaoyu.lin@seekmi.ai", dept: tr("销售"), role: "admin", account: "active", ids: 2 },
  { name: tr("周子航"), email: "zihang.zhou@seekmi.ai", dept: tr("研发"), role: "admin", account: "active", ids: 3 },
  { name: tr("王佳琪"), email: "jiaqi.wang@seekmi.ai", dept: tr("财务"), role: "member", account: "active", ids: 1 },
  { name: tr("赵可欣"), email: "kexin.zhao@seekmi.ai", dept: tr("数据"), role: "member", account: "active", ids: 1 },
  { name: tr("李想"), email: "xiang.li@seekmi.ai", dept: tr("研发"), role: "member", account: "active", ids: 2 },
  { name: tr("王一鸣"), email: "yiming.wang@seekmi.ai", dept: tr("研发"), role: "member", account: "none", ids: 1 },
  { name: tr("孙悦"), email: "yue.sun@seekmi.ai", dept: tr("市场"), role: "member", account: "active", ids: 1 },
  { name: "Tom Lee", email: "tom.lee@seekmi.ai", dept: tr("海外"), role: "member", account: "active", ids: 2 },
  { name: tr("吴静"), email: "jing.wu@seekmi.ai", dept: tr("人事"), role: "member", account: "disabled", ids: 1 },
  { name: tr("郑浩"), email: "hao.zheng@seekmi.ai", dept: tr("客服"), role: "viewer", account: "active", ids: 1 },
  { name: tr("何美琳"), email: "meilin.he@seekmi.ai", dept: tr("客服"), role: "viewer", account: "none", ids: 1 },
  { name: tr("冯磊"), email: "lei.feng@seekmi.ai", dept: tr("销售"), role: "member", account: "none", ids: 0 },
  { name: "Ava Chen", email: "ava.chen@seekmi.ai", dept: tr("海外"), role: "viewer", account: "active", ids: 1 },
]

export const daily = Array.from({ length: 25 }, (_, i) => {
  const base = [126, 189, 221, 168, 95, 63, 252, 326, 294, 347, 305, 116, 74, 378, 441, 410, 368, 420, 158, 100, 431, 483, 399, 462, 414][i]
  return { date: `10/${i + 1}`, credits: base }
})

export const byModel = [
  { model: "gpt-5.1", credits: 4210 },
  { model: "gpt-5.1-mini", credits: 1630 },
  { model: "gpt-realtime", credits: 780 },
  { model: "whisper-large-v3", credits: 220 },
]

export const plans = [
  { name: "Free", credits: "1,000", tag: tr("用真实工作试用助手"), state: "downgrade", bullets: [tr("完整助手，全部插件"), tr("后台任务与例行程序"), tr("团队记忆")] },
  { name: "Pro", credits: "10,000", tag: tr("适合认真干活的团队"), state: "current", bullets: [tr("包含 Free 全部功能"), tr("10 倍月度额度"), tr("优先支持")] },
  { name: "Max", credits: "100,000", tag: tr("适合重度依赖它的团队"), state: "upgrade", bullets: [tr("包含 Pro 全部功能"), tr("Pro 的 10 倍额度"), tr("优先支持")] },
] as const

export const demoPlans: Plans["plans"] = [
  { name: "free", credits_h: "1,000", state: "downgrade", action: "portal" },
  { name: "pro", credits_h: "10,000", state: "current", action: "" },
  { name: "max", credits_h: "100,000", state: "upgrade", action: "portal" },
]

// Extended workspace records for pagination, long content and mixed states.
// Addable catalogs and integrations stay curated; do not expand them with density fixtures.
const densityNames = [tr("客户续约提醒"),tr("每月项目进度汇总"),tr("整理跨部门评审反馈并生成待办清单"),tr("供应商交付追踪"),tr("产品反馈分类"),tr("季度预算核对"),tr("支持工单日报"),tr("海外客户会议准备"),tr("知识库内容巡检"),tr("研发发布风险汇总"),tr("市场活动效果分析"),tr("新同事入职指引"),tr("采购申请整理"),tr("合作伙伴周度跟进"),tr("移动端问题回访"),tr("销售预测与机会复盘")]
const densityLast = [
  tr("10月23日 {0}", ["10:00"]), tr("10月23日 {0}", ["09:00"]), tr("昨天 {0}", ["15:07"]), tr("今天 {0}", ["13:01"]),
  tr("今天 {0}", ["14:08"]), tr("10月1日 {0}", ["09:30"]), tr("今天 {0}", ["16:22"]), tr("10月23日 {0}", ["18:00"]),
  tr("10月23日 {0}", ["10:00"]), tr("10月23日 {0}", ["09:00"]), tr("今天 {0}", ["13:07"]), tr("今天 {0}", ["14:14"]),
  tr("今天 {0}", ["17:38"]), tr("10月1日 {0}", ["09:30"]), tr("今天 {0}", ["10:52"]), tr("10月23日 {0}", ["18:00"]),
]
densityNames.forEach((name, n) => {
  const base = tasks[n % tasks.length]
  tasks.push({ ...base, id: 1200 - n, title: name, goal: name, automation: undefined })
  automations.push({ ...automations[n % 8], id: 100 + n, name, goal: name, enabled: n % 4 !== 1, last: densityLast[n], more: undefined, runs7d: n % 4 === 1 ? 0 : n + 2 })
  skills.push({ id: `density-skill-${n}`, name: `density-skill-${n}`, title: name, on: n % 4 !== 1, what: name, perms: 1, refs: n % 5, access: [tr("读取云文档")] })
  library.push({ id: 100 + n * 2, name: `${name}.md`, kind: tr("文件"), owner: people[n % people.length].name, size: `${(n + 1) * 17} KB`, created: tr("昨天 15:10"), summary: name })
  library.push({ id: 101 + n * 2, name, kind: tr("逐字稿"), owner: people[n % people.length].name, size: `${18 + n} ${tr("分钟")}`, created: tr("今天 11:02"), parts: 5 })
})
const densityPeople = [tr("许知远"),tr("沈佳宁"),tr("陆星辰"),tr("程雨桐"),tr("顾言"),tr("苏沐"),tr("唐可"),tr("夏宁"),tr("叶晨"),tr("方予安"),tr("宋清和"),tr("季明"),tr("许诺"),tr("林若溪"),tr("温言"),tr("韩予")]
densityPeople.forEach((name, n) => people.push({ name, email: `demo.member.${n + 1}@example.com`, dept: tr("研发"), role: n % 5 === 0 ? "viewer" : n % 7 === 0 ? "admin" : "member", account: n % 5 === 0 ? "none" : n % 6 === 0 ? "disabled" : n % 7 === 0 ? "invited" : "active", ids: 1 + n % 3 }))
const channelBindings: Record<string, { id: string; account: string }[]> = {
  "siyuan.chen@seekmi.ai": [{ id: "feishu", account: "陈思远" }, { id: "slack", account: "@chen-siyuan" }],
  "xiaoyu.lin@seekmi.ai": [{ id: "feishu", account: "林晓雨" }, { id: "slack", account: "@xiaoyu-lin" }],
  "zihang.zhou@seekmi.ai": [{ id: "feishu", account: "周子航" }, { id: "slack", account: "@zihang-zhou" }, { id: "whatsapp", account: "+86 138 0013 2468" }],
  "jiaqi.wang@seekmi.ai": [{ id: "feishu", account: "王佳琪" }],
  "kexin.zhao@seekmi.ai": [{ id: "slack", account: "@kexin-zhao" }],
  "xiang.li@seekmi.ai": [{ id: "feishu", account: "李想" }, { id: "slack", account: "@xiang-li" }],
  "yiming.wang@seekmi.ai": [{ id: "feishu", account: "王一鸣" }],
  "yue.sun@seekmi.ai": [{ id: "feishu", account: "孙悦" }],
  "tom.lee@seekmi.ai": [{ id: "slack", account: "@tom-lee" }, { id: "whatsapp", account: "+1 415 555 0182" }],
  "jing.wu@seekmi.ai": [{ id: "feishu", account: "吴静" }],
  "hao.zheng@seekmi.ai": [{ id: "feishu", account: "郑浩" }],
  "meilin.he@seekmi.ai": [{ id: "feishu", account: "何美琳" }],
  "ava.chen@seekmi.ai": [{ id: "whatsapp", account: "+86 138 0013 9157" }],
}
people.forEach((person, n) => {
  person.channels = channelBindings[person.email] ?? Array.from({ length: person.ids }, (_, i) => {
    const id = (["feishu", "slack", "whatsapp"] as const)[(n + i) % 3]
    return { id, account: id === "feishu" ? person.name : id === "whatsapp" ? `+86 138 0013 ${String(1000 + n).slice(-4)}` : `@${person.email.split("@")[0]}` }
  })
})

for (const model of ["claude-sonnet-4.5", "claude-haiku-4.5", "deepseek-v3.2", "gemini-2.5-pro", "gemini-2.5-flash", "qwen3-235b", "gpt-5.1-codex", "text-embedding-3-large"]) byModel.push({ model, credits: 25 })
