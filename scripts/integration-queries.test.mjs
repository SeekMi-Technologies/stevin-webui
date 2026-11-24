import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import test from "node:test"
import ts from "typescript"

const source = await readFile(new URL("../src/lib/customize-queries.ts", import.meta.url), "utf8")
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2023 } })
const stub = "data:text/javascript," + encodeURIComponent("export const api = async (path) => path")
const { integrationsListQuery, integrationQuery } = await import("data:text/javascript;base64," + Buffer.from(outputText.replace("@/lib/api", stub)).toString("base64"))

test("list and detail fetch the selected language and cache each language separately", async () => {
  for (const lang of ["en", "zh"]) {
    const list = integrationsListQuery(lang)
    const detail = integrationQuery("a/b", lang)
    assert.equal(await list.queryFn(), `/api/integrations?lang=${lang}`)
    assert.equal(await detail.queryFn(), `/api/integrations/a%2Fb?lang=${lang}`)
  }
  assert.notDeepEqual(integrationsListQuery("en").queryKey, integrationsListQuery("zh").queryKey)
  assert.notDeepEqual(integrationQuery("a/b", "en").queryKey, integrationQuery("a/b", "zh").queryKey)
})
