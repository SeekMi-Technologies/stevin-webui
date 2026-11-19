// Wording the live page and its demo share.
import { tr } from "@/i18n"

// A call ends when its page is left: the question a draft gets, in a call's words.
export const CALL_LEAVE = {
  title: tr("结束通话并离开？"),
  description: tr("离开这个页面会结束当前通话，文字记录不会保留。"),
  cancel: tr("继续通话"),
  confirm: tr("结束并离开"),
}
// Things to say first, for someone who has not used a call before; choosing one starts the call.
export const EXAMPLES = ["上周哪些自动化失败了？", "帮我查看待审批的任务。", "我今天有哪些会？"]
