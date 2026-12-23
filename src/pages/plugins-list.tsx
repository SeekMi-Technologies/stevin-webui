// The plugins page's list: everything Stevin can use here. Its tabs say who can use it (团队 / 我的 /
// 可接入), the sections in each what it is (连接 / 技能). The rows come from three of core's lists:
// 插件, MCP and 技能, whose old addresses all open this page.
import * as React from "react"
import { ArrowRight, ArrowUpRight, RefreshCw } from "lucide-react"

import { EXPLORE_LABEL } from "@/components/customize"
import { CustomizeAdd } from "@/components/customize-add"
import { DetailTabs, useListed } from "@/components/detail"
import { LoadError, NoMatch, PageEmpty, SectionedListSkeleton } from "@/components/list-states"
import { byName, clampSearch, IconTip, ListIcons, ListSearch, ListSort, ListToolbar, useListQuery } from "@/components/list-toolbar"
import { ItemGrid, ListSection } from "@/components/page-table"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { tr } from "@/i18n"
import type { PluginEntry } from "@/lib/plugin-entries"
import { navigate } from "@/lib/router"
import { useUrlState } from "@/lib/url-state"
import { cn, MUTED_LINK } from "@/lib/utils"
import { usePluginEntries } from "@/pages/integrations-live"
import { LiveCustomMcpDialog, useMcpEntries } from "@/pages/mcps-live"
import { NewSkillDialog, useSkillEntries } from "@/pages/skills-live"
import { useSession } from "@/session"

const SHOWN = 8
const SORTS = byName((e: PluginEntry) => e.title)
const VIEWS = ["team", "mine", "available"] as const
type View = (typeof VIEWS)[number]
const VIEW_LABEL: Record<View, string> = { team: tr("团队"), mine: tr("我的|插件"), available: tr("可接入") }
const TABS = VIEWS.map((id) => ({ id, label: VIEW_LABEL[id] }))

const urlsOf = (entries: PluginEntry[], base: PluginEntry["base"]) => entries.filter((e) => e.base === base).map((e) => e.url)
const isSkill = (e: PluginEntry) => e.base === "skills"
const viewOf = (e: PluginEntry): View => e.group === "available" ? "available" : e.group === "yours" ? "mine" : "team"

export function PluginsListPage({ creating }: { creating: boolean }) {
  const { can, visible } = useSession()
  const [view, setView] = useUrlState<View>("view", "team", VIEWS)
  const tools = useListQuery(SORTS)
  const plugins = usePluginEntries(visible("integrations"))
  const mcps = useMcpEntries(visible("mcps"), clampSearch(tools.q.trim()))
  const skills = useSkillEntries(visible("skills"))
  const [customMcp, setCustomMcp] = React.useState(false)
  const [expanded, setExpanded] = React.useState<Record<string, boolean>>({})

  const sources = [plugins, mcps, skills]
  const pluginKeys = new Set(plugins.entries.map((e) => e.key))
  const all = sources.flatMap((s) => s.entries).filter((e) => !e.managedBy || !pluginKeys.has(`integrations:${e.managedBy}`))
  const needle = tools.q.trim().toLowerCase()
  const found = needle ? all.filter((e) => e.text.toLowerCase().includes(needle)) : all
  const compare = SORTS.find((o) => o.value === tools.sort)?.compare
  const rows = compare ? [...found].sort(compare) : found
  const here = rows.filter((e) => viewOf(e) === view)
  const sections = [
    { id: `${view}-connections`, title: tr("连接|列表"), rows: here.filter((e) => !isSkill(e)), typed: false },
    { id: `${view}-skills`, title: tr("技能"), rows: here.filter((e) => isSkill(e) && e.group !== "others"), typed: false },
    { id: "others", title: tr("成员的技能"), rows: here.filter((e) => e.group === "others"), typed: false },
    // A search looks past the open tab: what the others hold follows, under their names.
    ...(tools.searching ? VIEWS.filter((v) => v !== view).map((v) => ({ id: v, title: VIEW_LABEL[v], rows: rows.filter((e) => viewOf(e) === v), typed: true })) : []),
  ].filter((s) => s.rows.length > 0).map((s) => ({ ...s, rows: [...s.rows.filter((e) => e.attention), ...s.rows.filter((e) => !e.attention)] }))
  const listed = sections.flatMap((s) => s.rows)
  useListed("integrations", urlsOf(listed, "integrations"))
  useListed("mcps", urlsOf(listed, "mcps"))
  useListed("skills", urlsOf(listed, "skills"))

  const section = ({ id, title, rows, typed }: (typeof sections)[number]) => {
    const short = Math.max(SHOWN, rows.filter((e) => e.attention).length)
    const open = tools.searching || expanded[id]
    const items = rows.slice(0, open ? rows.length : short).map((e) => <React.Fragment key={e.key}>{e.render(typed)}</React.Fragment>)
    return (
      <ListSection key={id} id={id} title={title} count={rows.length} action={rows.length > short && !tools.searching
        ? <Button variant="ghost" size="sm" onClick={() => setExpanded((v) => ({ ...v, [id]: !v[id] }))}>{open ? tr("收起") : tr("显示全部 {0} 个", [rows.length])}</Button> : undefined}>
        {rows[0].group === "available" ? <ItemGrid>{items}</ItemGrid> : items}
      </ListSection>
    )
  }

  const failed = sources.filter((s) => s.error)
  const retry = () => failed.forEach((s) => s.retry())
  const ready = sources.every((s) => s.ready || s.error)
  const canAddSkill = can("skills:write")

  const failedAll = failed.length > 0 && !all.length && ready
  return (
    <>
      <DetailTabs value={view} onValueChange={setView} tabs={TABS} label={EXPLORE_LABEL} variant="plain" />
      <div className="flex flex-col gap-4">
        <ListToolbar>
          <ListIcons>
            {(!ready || all.length > 0 || tools.searching) && <>
              <ListSearch value={tools.q} onChange={tools.setQ} label={tr("搜索插件")} />
              <ListSort value={tools.sort} onValueChange={tools.setSort} options={SORTS} />
            </>}
            {view === "team" && skills.sync && (
              <IconTip label={tr("同步仓库")}>
                <Button variant="ghost" size="icon" aria-label={tr("同步仓库")} disabled={skills.sync.pending} onClick={skills.sync.run}>
                  {skills.sync.pending ? <Spinner aria-hidden="true" /> : <RefreshCw />}
                </Button>
              </IconTip>
            )}
          </ListIcons>
          <CustomizeAdd canAddMcp={can("resources:write")} canAddSkill={canAddSkill} onAddMcp={() => setCustomMcp(true)} />
        </ListToolbar>
        {!failedAll && ready && (failed.length > 0 || mcps.catalogFailed) && (
          <p className="text-xs text-muted-foreground">
            {failed.length ? tr("部分插件暂时无法加载。") : tr("部分 MCP 目录暂时无法加载。")}{" "}
            <button type="button" className={cn(MUTED_LINK, "font-medium")} onClick={failed.length ? retry : mcps.retryCatalog}>{tr("重试")}</button>
          </p>
        )}
        {failedAll ? <LoadError title={tr("插件加载失败")} error={failed[0].error} retry={retry} />
          : !ready || (mcps.searching && !rows.length) ? <SectionedListSkeleton rows={view === "available" ? 0 : 6} cards={view === "available" ? 6 : 0} />
          : tools.searching && !rows.length ? <NoMatch>{tr("没有与「{0}」匹配的插件", [tools.q.trim()])}</NoMatch>
          : !tools.searching && !here.length ? (
            view === "mine" ? (
              <PageEmpty title={tr("你还没有自己的技能。")} description={tr("创建技能，定义 Stevin 处理特定任务的标准流程与规范。")}>
                {canAddSkill && <Button variant="secondary" onClick={() => navigate("skills/new", { search: location.search })}>{tr("新建技能")}<ArrowRight data-icon="inline-end" /></Button>}
              </PageEmpty>
            ) : view === "team" ? (
              <PageEmpty title={tr("连接团队工具")} description={tr("连接飞书、Lark 或 Slack，在聊天中使用 Stevin。")}>
                <Button variant="secondary" onClick={() => setView("available")}>{tr("查看可接入的插件")}</Button>
              </PageEmpty>
            ) : <PageEmpty title={tr("暂无可接入的插件")} description={tr("可接入的插件都已接入。")} />
          ) : (
            <div className="flex flex-col gap-6">
              {sections.map(section)}
              {view === "team" && !tools.searching && skills.repo && <p className="text-xs text-muted-foreground">{tr("团队技能来自仓库")} <a className={cn("font-medium", MUTED_LINK)} href={`https://github.com/${skills.repo}`} target="_blank" rel="noopener">{skills.repo}<ArrowUpRight className="ml-0.5 inline size-3.5" /></a></p>}
            </div>
          )}
        {plugins.dialogs}
        {mcps.dialogs}
        {skills.dialogs}
        {creating && canAddSkill && <NewSkillDialog />}
        <LiveCustomMcpDialog open={customMcp} onOpenChange={setCustomMcp} onBrowseAvailable={() => setView("available")} />
      </div>
    </>
  )
}
