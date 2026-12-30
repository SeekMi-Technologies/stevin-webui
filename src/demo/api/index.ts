// The demo's core: api() (lib/api.ts) asks this instead of the network, and gets the shapes core
// returns. Writes change the lists kept here until the page reloads.
import type { Handler, Method } from "./http"
import { earlierTranscript, tasks, transcript } from "../data"
import { at, notFound } from "./http"
import { automationsApi } from "./automations"
import { integrationsApi } from "./integrations"
import { libraryApi } from "./library"
import { mcpsApi } from "./mcps"
import { peopleApi } from "./people"
import { skillsApi } from "./skills"

const callsApi: Handler = (method, [area, resource, sid]) => {
  if (method !== "GET" || area !== "live" || resource !== "calls") return
  const calls = [transcript, earlierTranscript].map((lines, index) => {
    const started = at(index + 1, lines[0].at.slice(0, 5))
    const items = lines.filter((line) => line.who !== "work").map((line) => ({
      who: line.who === "you" ? "you" : "stevin",
      text: line.text,
      at: started.slice(0, 11) + line.at + "Z",
    }))
    return {
      call_sid: "demo-" + index, first_words: lines[0].text, started_at: items[0].at,
      duration_s: (Date.parse(items[items.length - 1].at) - Date.parse(items[0].at)) / 1000,
      turns: items.filter((line) => line.who === "you").length, end_reason: "", items,
    }
  })
  if (sid) return calls.find((call) => call.call_sid === sid) ?? notFound()
  return { calls }
}

let waiting = tasks.filter((t) => t.status === "review").map((t) => ({
  approval_id: String(t.id), session_id: "demo", title: t.title, query: t.goal, automation_id: null, created_by: t.requester,
  calls: [{ tool: t.approval ?? "", display: t.affected?.join("\n") ?? t.approvalNote ?? "" }],
  remember_label: "", escalated: false, can_approve: true, can_reject: true, created: at(0, t.time),
}))
const approvalsApi: Handler = (method, [area, , resource, id]) => {
  if (method === "GET" && area === "approvals") return { approvals: waiting }
  if (method !== "POST" || area !== "sessions" || resource !== "approvals") return
  if (!waiting.some((a) => a.approval_id === id)) return notFound()
  waiting = waiting.filter((a) => a.approval_id !== id)
  return { detail: "" }
}

const HANDLERS: Handler[] = [callsApi, approvalsApi, automationsApi, libraryApi, mcpsApi, peopleApi, skillsApi, integrationsApi]

export async function demoApi(method: Method, path: string, body: unknown): Promise<unknown> {
  const url = new URL(path, "http://demo")
  const parts = url.pathname.split("/").filter(Boolean).slice(1).map(decodeURIComponent)
  // A beat, so buttons show they are working as they do against core.
  await new Promise((done) => setTimeout(done, 120))
  for (const handler of HANDLERS) {
    const answer = handler(method, parts, url.searchParams, (body ?? {}) as Record<string, unknown>)
    // A copy: core never hands out the object it keeps.
    if (answer !== undefined) return structuredClone(answer)
  }
  return notFound()
}
