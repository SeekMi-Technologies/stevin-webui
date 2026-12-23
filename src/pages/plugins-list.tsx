// The plugins page's list: everything Stevin can use here. Its tabs say who can use it (团队 / 我的 /
// 可接入), the sections in each what it is (连接 / 技能). The rows come from three of core's lists:
// 插件, MCP and 技能, whose old addresses all open this page.
import * as React from "react"
import { ArrowRight, ArrowUpRight, RefreshCw } from "lucide-react"

import { EXPLORE_LABEL } from "@/components/customize"
import { CustomizeAdd } from "@/components/customize-add"
import { DetailTabs, useListed } from "@/components/detail"
import { LoadError, NoMatch, PageEmpty, SectionedListSkeleton } from "@/components/list-states"
import { byName, clampSearch, IconTip, ListIcons, ListSearch, ListSort, ListToolbar, useListTools } from "@/components/list-toolbar"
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
  const [query] = useUrlState("q", "")
  const plugins = usePluginEntries(visible("integrations"))
  const mcps = useMcpEntries(visible("mcps"), clampSearch(query.trim()))
  const skills = useSkillEntries(visible("skills"))
  const [customMcp, setCustomMcp] = React.useState(false)
  const [expanded, setExpanded] = React.useState<Record<string, boolean>>({})

  const sources = [plugins, mcps, skills]
  const all = sources.flatMap((s) => s.entries)
  const tools = useListTools(all, (e) => e.text, byName((e: PluginEntry) => e.title))
  useListed("integrations", urlsOf(tools.rows, "integrations"))
  useListed("mcps", urlsOf(tools.rows, "mcps"))
  useListed("skills", urlsOf(tools.rows, "skills"))

  const section = (id: string, title: string, found: PluginEntry[], typed = false) => {
    if (!found.length) return null
    const rows = tools.sort === "name" ? found : [...found.filter((e) => e.attention), ...found.filter((e) => !e.attention)]
    const open = tools.searching || expanded[id]
    const items = rows.slice(0, open ? rows.length : SHOWN).map((e) => <React.Fragment key={e.key}>{e.render(typed)}</React.Fragment>)
    return (
      <ListSection key={id} id={id} title={title} count={rows.length} action={rows.length > SHOWN && !tools.searching
        ? <Button variant="ghost" size="sm" onClick={() => setExpanded((v) => ({ ...v, [id]: !v[id] }))}>{open ? tr("收起") : tr("显示全部 {0} 个", [rows.length])}</Button> : undefined}>
        {rows[0].group === "available" ? <ItemGrid>{items}</ItemGrid> : items}
      </ListSection>
    )
  }

  const failed = sources.filter((s) => s.error)
  const retry = () => failed.forEach((s) => s.retry())
  const ready = sources.every((s) => s.ready || s.error)
  const canAddSkill = can("skills:write")
  const here = tools.rows.filter((e) => viewOf(e) === view)
  // A search looks past the open tab: what the others hold follows, under their names.
  const elsewhere = tools.searching ? VIEWS.filter((v) => v !== view).map((v) => section(v, VIEW_LABEL[v], tools.rows.filter((e) => viewOf(e) === v), true)) : []

  if (failed.length && !all.length && ready) return (
    <LoadError title={tr("插件加载失败")} error={failed[0].error} retry={retry} />
  )
  return (
    <>
      <DetailTabs value={view} onValueChange={setView} tabs={TABS} label={EXPLORE_LABEL} variant="plain" />
      <div className="flex flex-col gap-4">
        <ListToolbar>
          <ListIcons>
            {(!ready || all.length > 0 || tools.searching) && <>
              <ListSearch value={tools.q} onChange={tools.setQ} label={tr("搜索插件")} />
              <ListSort value={tools.sort} onValueChange={tools.setSort} options={byName((e: PluginEntry) => e.title)} />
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
        {ready && (failed.length > 0 || mcps.catalogFailed) && (
          <p className="text-xs text-muted-foreground">
            {failed.length ? tr("部分插件暂时无法加载。") : tr("部分 MCP 目录暂时无法加载。")}{" "}
            <button type="button" className={cn(MUTED_LINK, "font-medium")} onClick={failed.length ? retry : mcps.retryCatalog}>{tr("重试")}</button>
          </p>
        )}
        {!ready || (mcps.searching && !tools.rows.length) ? <SectionedListSkeleton rows={view === "available" ? 0 : 6} cards={view === "available" ? 6 : 0} />
          : tools.searching && !tools.rows.length ? <NoMatch>{tr("没有与「{0}」匹配的插件", [tools.q.trim()])}</NoMatch>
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
              {section(`${view}-connections`, tr("连接|列表"), here.filter((e) => !isSkill(e)))}
              {section(`${view}-skills`, tr("技能"), here.filter((e) => isSkill(e) && e.group !== "others"))}
              {section("others", tr("成员的技能"), here.filter((e) => e.group === "others"))}
              {elsewhere}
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
