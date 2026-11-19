import { Plus, Server } from "lucide-react"

import { PageEmpty } from "@/components/page-table"
import { Button } from "@/components/ui/button"
import { tr } from "@/i18n"

export function McpListEmpty({ discover, onDiscover, onAdd }: {
  discover: boolean
  onDiscover?: () => void
  onAdd?: () => void
}) {
  return (
    <PageEmpty icon={<Server />}
      title={discover ? tr("暂无可接入的 MCP") : tr("还没有接入 MCP")}
      description={tr("添加 MCP 服务器，让 Stevin 使用其中的工具。")}>
      {onDiscover ? <Button variant="secondary" onClick={onDiscover}>{tr("查看可接入的 MCP")}</Button>
        : onAdd ? <Button variant="secondary" onClick={onAdd}><Plus data-icon="inline-start" />{tr("添加 MCP")}</Button> : null}
    </PageEmpty>
  )
}
