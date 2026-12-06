// Wording the live page and its demo share.
import { tr } from "@/i18n"

export const LIVE_TABS = [
  { id: "voice", label: tr("语音") },
  { id: "transcript", label: tr("逐字稿") },
] as const
export type LiveView = (typeof LIVE_TABS)[number]["id"]

// A call ends when its page is left: the question a draft gets, in a call's words.
export const CALL_LEAVE = {
  title: tr("结束通话并离开？"),
  description: tr("离开这个页面会结束当前通话，文字记录不会保留。"),
  cancel: tr("继续通话"),
  confirm: tr("结束并离开"),
}
