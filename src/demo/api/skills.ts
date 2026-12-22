import { ApiError } from "@/lib/api"
import { tr } from "@/i18n"
import type { SkillDetail, SkillRow } from "@/lib/skills"
import { skills } from "../data"
import { ME } from "../me"
import { at, notFound, type Handler } from "./http"

type Files = Pick<SkillDetail, "content" | "body" | "blurb" | "ref_files">
// files: what each revision said, by revision, so switching back brings its files back.
type Kept = SkillDetail & { section: "team" | "mine" | "others"; files: Record<string, Files> }

const filesOf = ({ content, body, blurb, ref_files }: Files): Files => ({ content, body, blurb, ref_files })

const docOf = (name: string, what: string, body: string) => `---\nname: ${name}\ndescription: ${what}\n---\n${body}`
const refFile = (name: string, text: string) => ({ name, text, html: "" })
const revision = (n: number, created: string, active: boolean) => ({ revision: `demo-${n}`, created, active, source: {} })

const kept: Kept[] = skills.map((s) => {
  const section = s.section ?? "team"
  const body = tr("# {0}\n\n{1}\n\n## 步骤\n1. 确认要处理的资料和范围。\n2. 按上面的说明整理。\n3. 把结果发回对话，等人确认。", [s.title ?? s.name, s.what])
  const made: Kept = {
    files: {}, name: s.name, title: s.title, publisher: section === "team" ? "team" : "person", resource_id: s.id, revision: "demo-2", blurb: s.what, scopes: s.access,
    refs: [], enabled: s.on, status: "active", pinned: false, required_by: [], owner: s.owner ?? (section === "mine" ? ME.user.id : ""), url: "", section,
    body, body_html: "", content: docOf(s.name, s.what, body), writable: true, can_team: true,
    ref_files: Array.from({ length: s.refs }, (_, i) => refFile(`references/part-${i + 1}.md`, tr("# 补充资料 {0}\n\n按需读取的参考内容。", [i + 1]))),
    revisions: [revision(2, at(6, "15:20"), true), revision(1, at(40, "11:05"), false)],
  }
  for (const r of made.revisions) made.files[r.revision] = filesOf(made)
  return made
})

const rowOf = ({ section: _section, files: _files, revisions, ref_files, body: _body, body_html: _html, content: _content, writable: _writable, can_team: _team, ...s }: Kept): SkillRow => {
  void _section; void _files; void _body; void _html; void _content; void _writable; void _team
  return { ...s, revisions: revisions.length, refs: ref_files.map((f) => f.name) }
}
const list = (section: Kept["section"]) => kept.filter((s) => s.section === section).map(rowOf)

function write(s: Kept, body: Record<string, unknown>) {
  const content = String(body.content)
  s.content = content
  s.body = content.replace(/^---\n[\s\S]*?\n---\n/, "")
  s.blurb = (/^description:\s*(.*)$/m.exec(content)?.[1] ?? s.blurb).replace(/^"|"$/g, "")
  s.ref_files = Object.entries((body.refs ?? {}) as Record<string, string>).map(([name, text]) => refFile(name, text))
  s.revisions = [revision(s.revisions.length + 1, new Date().toISOString(), true), ...s.revisions.map((r) => ({ ...r, active: false }))]
  s.revision = s.revisions[0].revision
  s.files[s.revision] = filesOf(s)
}

export const skillsApi: Handler = (method, [area, publisher, name, verb, rev], query, body) => {
  if (area !== "skills") return undefined
  if (!publisher) {
    if (method === "GET") return { team: list("team"), mine: list("mine"), others: list("others"), repo: "" }
    const slug = /^name:\s*(\S+)$/m.exec(String(body.content))?.[1] ?? ""
    const section = body.team ? "team" as const : "mine" as const
    if (kept.some((s) => s.section === section && s.name === slug)) throw new ApiError(409, "A skill with this name already exists.")
    const made: Kept = {
      files: {}, name: slug, publisher: body.team ? "team" : "person", resource_id: slug, revision: "", blurb: "", scopes: [], refs: [], enabled: true, status: "active", pinned: false, required_by: [],
      owner: body.team ? "" : ME.user.id, url: "", section, body: "", body_html: "", content: "", writable: true, can_team: true, ref_files: [], revisions: [],
    }
    write(made, body)
    kept.unshift(made)
    return rowOf(made)
  }
  if (publisher === "sync") return { sha: "demo" }
  const owner = query.get("owner")
  const s = kept.find((x) => x.publisher === publisher && x.name === name && (owner ? x.owner === owner : x.section !== "others")) ?? notFound()
  if (verb === "enabled") { s.enabled = !!body.enabled; return {} }
  if (verb === "publish") {
    if (kept.some((x) => x !== s && x.section === "team" && x.name === s.name)) throw new ApiError(409, "A team skill with this name already exists.")
    Object.assign(s, { publisher: "team", section: "team", owner: "" }); return rowOf(s)
  }
  if (verb === "revisions") { s.revisions = s.revisions.map((r) => ({ ...r, active: r.revision === rev })); Object.assign(s, s.files[rev], { revision: rev }); return {} }
  if (method === "PUT") { write(s, body); return rowOf(s) }
  if (method === "DELETE") { kept.splice(kept.indexOf(s), 1); return {} }
  const { section: _section, files: _files, ...detail } = s
  void _section; void _files
  return detail
}
