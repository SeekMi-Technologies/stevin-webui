import { tr } from "@/i18n"
import type { Artifact, Listed } from "@/lib/library"
import { library, people, transcriptPreview, type LibItem } from "../data"
import { at, notFound, type Handler } from "./http"

const SUMMARY = tr("确定 11 月 8 日凌晨做数据迁移，预计 3 小时、期间只读；回滚靠全量快照加增量日志，20 分钟内完成。会后由林晓雨把迁移和回滚文档发给星河科技。")
const isRecording = (l: LibItem) => l.kind === "transcript"
const TEXT = /\.(md|py|csv)$/

const row = (l: LibItem): Listed => ({
  id: String(l.id), kind: l.kind, created: at(...l.created),
  chars: isRecording(l) ? transcriptPreview.reduce((n, t) => n + t.text.length, 0) : 0,
  person_id: people.find((p) => p.name === l.owner)?.email ?? "", person_name: l.owner,
  title: isRecording(l) ? l.name : "", duration_s: isRecording(l) ? l.size : 0, language: isRecording(l) ? "zh" : "",
  summary: isRecording(l) ? SUMMARY : "", published: false,
  filename: isRecording(l) ? "" : l.name, version: 2, size_bytes: isRecording(l) ? 0 : l.size,
})

// A recording's parts split its length evenly; each carries the next few lines of the sample call.
function sectionsOf(l: LibItem): Artifact["sections"] {
  const parts = l.parts ?? 1
  const each = l.size / parts
  return Array.from({ length: parts }, (_, i) => ({
    id: `${l.id}-${i}`, start_s: Math.round(i * each), end_s: Math.round((i + 1) * each),
    text: [0, 1, 2].map((n) => transcriptPreview[(i * 3 + n) % transcriptPreview.length]).map((t) => `${t.who}：${t.text}`).join("\n"),
  }))
}

function one(id: string): Artifact {
  const [base, old] = id.split("-v")
  const l = library.find((x) => String(x.id) === base) ?? notFound()
  const { person_name: _name, filename, version: _version, size_bytes, ...shared } = row(l)
  void _name; void _version
  if (isRecording(l)) return { ...shared, sections: sectionsOf(l), body: "" }
  const body = TEXT.test(l.name) ? tr("# {0}\n\n这是演示文件，内容只用来看界面。", [l.name]) : ""
  return {
    ...shared, id, sections: [], body, filename, size_bytes, version: old ? 1 : 2,
    versions: [{ id: base, version: 2, created: at(...l.created) }, { id: `${base}-v1`, version: 1, created: at(l.created[0] + 5, "09:12") }],
    ...(body ? { download: `data:text/plain;charset=utf-8,${encodeURIComponent(body)}` } : {}),
  }
}

export const libraryApi: Handler = (method, [area, id]) => {
  if (area !== "artifacts" || method !== "GET") return undefined
  return id ? one(id) : { artifacts: library.map(row), total: library.length }
}
