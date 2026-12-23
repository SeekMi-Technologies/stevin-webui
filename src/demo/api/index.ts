// The demo's core: api() (lib/api.ts) asks this instead of the network, and gets the shapes core
// returns. Writes change the lists kept here until the page reloads.
import type { Handler, Method } from "./http"
import { notFound } from "./http"
import { automationsApi } from "./automations"
import { integrationsApi } from "./integrations"
import { libraryApi } from "./library"
import { mcpsApi } from "./mcps"
import { peopleApi } from "./people"
import { skillsApi } from "./skills"

const HANDLERS: Handler[] = [automationsApi, libraryApi, mcpsApi, peopleApi, skillsApi, integrationsApi]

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
