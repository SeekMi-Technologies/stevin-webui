import { tr } from "@/i18n"
import { splitExtension, type Artifact, type Listed } from "@/lib/library"
import type { LibraryPage } from "@/lib/page-queries"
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
  can_edit: true, can_delete: true,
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
  const text = tr("# {0}\n\n这是演示文件，内容只用来看界面。", [l.name])
  const body = TEXT.test(l.name) ? text : ""
  return {
    ...shared, id, sections: [], body, filename, size_bytes, version: old ? 1 : 2,
    versions: [{ id: base, version: 2, created: at(...l.created) }, { id: `${base}-v1`, version: 1, created: at(l.created[0] + 5, "09:12") }],
    download: `data:text/plain;charset=utf-8,${encodeURIComponent(text)}`,
  }
}

// One page as core answers it: each menu's counts leave out that menu's own choice.
function page(query: URLSearchParams): LibraryPage {
  const list = (name: string) => (query.get(name) ?? "").split(",").filter(Boolean)
  const kinds = list("kind"), owners = list("owner"), q = (query.get("q") ?? "").toLowerCase()
  const found = library.map(row).filter((a) => `${a.title}${a.filename} ${a.summary} ${a.person_name}`.toLowerCase().includes(q))
  const ofKind = (a: Listed) => !kinds.length || kinds.includes(a.kind)
  const ofOwner = (a: Listed) => !owners.length || owners.includes(a.person_id)
  const name = (a: Listed) => a.title || a.filename
  // The seed is kept newest first.
  const rows = found.filter((a) => ofKind(a) && ofOwner(a))
  if (query.get("sort") === "name") rows.sort((a, b) => name(a).localeCompare(name(b)))
  const people = new Map<string, { id: string; name: string; count: number }>()
  for (const a of found.filter(ofKind)) {
    const owner = people.get(a.person_id) ?? { id: a.person_id, name: a.person_name, count: 0 }
    people.set(a.person_id, { ...owner, count: owner.count + 1 })
  }
  const count = (kind: string) => found.filter((a) => a.kind === kind && ofOwner(a)).length
  const limit = Number(query.get("limit")) || rows.length || 1, at = Number(query.get("page")) || 1
  return {
    artifacts: rows.slice((at - 1) * limit, at * limit), total: rows.length, page: at, limit,
    facets: { kinds: { transcript: count("transcript"), file: count("file") }, owners: [...people.values()] },
  }
}

export const libraryApi: Handler = (method, [area, id], query, body) => {
  if (area !== "artifacts") return undefined
  if (method === "GET") return id ? one(id) : page(query)
  if (!id) return undefined
  const at = library.findIndex((l) => String(l.id) === id.split("-v")[0])
  if (at < 0) return notFound()
  const item = library[at]
  if (method === "PATCH") {
    item.name = String(body.name).trim() + (isRecording(item) ? "" : splitExtension(item.name).extension)
    const { title, filename } = row(item)
    return { id, title, filename }
  }
  if (method !== "DELETE") return undefined
  library.splice(at, 1)
  return { deleted: id, ids: isRecording(item) ? [id] : [String(item.id), `${item.id}-v1`] }
}
