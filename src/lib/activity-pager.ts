// Keeps the activity list's concise pagination copy while reconciling search
// match counts with folded automation rows so visible rows and footer counts match.

export type ActivityPagerInput = {
  page: number
  visibleRows: number
  pageRuns: number
  totalRuns?: number
  searching: boolean
}

export type ActivityTranslator = (text: string, values?: unknown[]) => string

const defaultTranslate: ActivityTranslator = (text, values = []) =>
  text.replace(/\{(\d+)\}/g, (_, i) => String(values[Number(i)] ?? ""))

export function activityPagerLabel(
  { page, visibleRows, pageRuns, totalRuns, searching }: ActivityPagerInput,
  translate: ActivityTranslator = defaultTranslate
): string {
  if (searching) {
    return pageRuns > visibleRows
      ? translate("这一页有 {0} 行匹配（含 {1} 次运行）", [visibleRows, pageRuns])
      : translate("这一页有 {0} 条匹配", [visibleRows])
  }
  return totalRuns === undefined
    ? translate("第 {0} 页", [page])
    : translate("第 {0} 页，共 {1} 条", [page, totalRuns])
}
