import { tr } from "@/i18n"
import { toast } from "@/lib/toast"

export function copyText(value: string, done: string) {
  void (async () => {
    try {
      await navigator.clipboard.writeText(value)
      toast.success(done)
    } catch {
      toast.error(tr("复制失败，请重试"))
    }
  })()
}
