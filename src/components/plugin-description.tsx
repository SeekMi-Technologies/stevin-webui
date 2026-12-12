import { tr } from "@/i18n"

export function PluginDescription({ id, description }: { id: string; description: string }) {
  if (id !== "github") return <p className="max-w-3xl text-sm leading-[1.6] text-foreground [overflow-wrap:anywhere]">{description}</p>
  return (
    <div className="flex max-w-3xl flex-col gap-3 text-sm leading-[1.6] text-foreground [overflow-wrap:anywhere]">
      <p>{description}</p>
      <ul className="list-disc space-y-2 pl-5 text-[13.5px] leading-[1.55]">
        <li><strong className="font-semibold">{tr("对话|GitHub")}</strong> — {tr("在聊天里让 Stevin 查 issue、看 PR、读仓库里的代码和文档。")}</li>
        <li><strong className="font-semibold">{tr("自动化")}</strong> — {tr("在自动化任务里让 Stevin 整理 issue、跟进 PR。")}</li>
        <li><strong className="font-semibold">{tr("默认仓库")}</strong> — {tr("没有指明仓库时，Stevin 用你设好的那一个。")}</li>
      </ul>
    </div>
  )
}
