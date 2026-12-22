import { tr } from "@/i18n"
import type { AuditCategory, AuditItem } from "@/lib/audit-log"
import { ROLE_LABEL } from "@/lib/domain-labels"
import { whenExact } from "@/lib/time"

export function buildDemoAuditSeed(): AuditItem[] {
  const now = Date.now()
  const minsAgo = (m: number) => new Date(now - m * 60_000).toISOString()
  const make = (offset: number, category: AuditCategory, who: string, what: string, to: string): AuditItem => {
    const ts = minsAgo(offset)
    return { id: `demo-${offset}`, category, who, what, to, ts, at: whenExact(ts, ts) }
  }
  return [
    make(18, "permission", tr("陈思远"), tr("修改了 {0} · {1}", [ROLE_LABEL.member, tr("连接和配置")]), `${tr("不允许")} → ${tr("允许")}`),
    make(18, "permission", tr("陈思远"), tr("修改了 {0} · {1}", [ROLE_LABEL.member, tr("查看插件")]), `${tr("不允许")} → ${tr("允许")}`),
    make(75, "member", tr("林嘉禾"), tr("修改了 {0} 的角色", [tr("周予安")]), `${ROLE_LABEL.viewer} → ${ROLE_LABEL.member}`),
    make(140, "model", tr("陈思远"), tr("修改了{0}的默认模型", [tr("对话")]), `GPT-5.1 → Claude Sonnet 4.6`),
    make(260, "member", tr("林嘉禾"), tr("邀请了 {0}", ["alex@acme.io"]), ""),
    make(420, "package", tr("陈思远"), tr("修改了可安装的软件包"), "+ pdfplumber  − xlsx"),
    make(690, "permission", tr("陈思远"), tr("修改了 {0} · {1}", [ROLE_LABEL.member, tr("创建和取消任务")]), `${tr("本人")} → ${tr("全部")}`),
    make(690, "permission", tr("陈思远"), tr("修改了 {0} · {1}", [ROLE_LABEL.member, tr("查看任务")]), `${tr("本人")} → ${tr("全部")}`),
    make(1180, "member", tr("林嘉禾"), tr("修改了 {0} 的账号状态", [tr("沈亦舒")]), `${tr("启用")} → ${tr("停用")}`),
    make(1540, "model", tr("陈思远"), tr("修改了{0}的默认模型", [tr("自动化")]), `${tr("跟随默认")} → GPT-5.1 Mini`),
    make(2100, "member", tr("陈思远"), tr("给 {0} 开通了账号", [tr("顾明朗")]), ""),
    make(2840, "permission", tr("林嘉禾"), tr("修改了 {0} · {1}", [ROLE_LABEL.admin, tr("审批任务")]), `${tr("本人")} → ${tr("全部")}`),
    make(3600, "setting", tr("陈思远"), tr("修改了设置"), `${tr("关闭")} → ${tr("开启")}`),
  ]
}
