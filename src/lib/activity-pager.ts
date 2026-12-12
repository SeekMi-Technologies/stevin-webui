// Reconciles activity list pagination counts with folded automation runs.
// Every visible row on screen may represent 1 task or a collapsed run group, so
// the label always states visible rows explicitly alongside raw run counts.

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
  const folded = pageRuns > visibleRows
  if (searching) {
    return folded
      ? translate("当前页匹配 {0} 行（含 {1} 次运行）", [visibleRows, pageRuns])
      : translate("当前页匹配 {0} 条", [visibleRows])
  }
  if (folded) {
    return totalRuns !== undefined
      ? translate("第 {0} 页 · 本页 {1} 行（含 {2} 次运行），共 {3} 次运行", [page, visibleRows, pageRuns, totalRuns])
      : translate("第 {0} 页 · 本页 {1} 行（含 {2} 次运行）", [page, visibleRows, pageRuns])
  }
  return totalRuns !== undefined
    ? translate("第 {0} 页 · 本页 {1} 条，共 {2} 条", [page, visibleRows, totalRuns])
    : translate("第 {0} 页 · 本页 {1} 条", [page, visibleRows])
}
