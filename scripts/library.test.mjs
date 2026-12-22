import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import test from "node:test"
import ts from "typescript"

const source = await readFile(new URL("../src/lib/library.ts", import.meta.url), "utf8")
const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext } })
const lib = await import("data:text/javascript;base64," + Buffer.from(outputText).toString("base64"))

test("a rename edits the name and leaves the extension", () => {
  assert.deepEqual(lib.splitExtension("Q3 报告.pdf"), { stem: "Q3 报告", extension: ".pdf" })
  assert.deepEqual(lib.splitExtension("backup.tar.gz"), { stem: "backup.tar", extension: ".gz" })
  for (const whole of ["README", ".env", "draft.", ""]) assert.deepEqual(lib.splitExtension(whole), { stem: whole, extension: "" })
})

test("a name core would refuse is caught before it is sent", () => {
  for (const name of ["", "  ", "..", " . "]) assert.equal(lib.nameProblem(name), "empty")
  for (const name of ["a/b", "a\\b", "a\tb"]) assert.equal(lib.nameProblem(name), "characters")
  for (const name of ["周会", " v2.0 ", "a-b (1)"]) assert.equal(lib.nameProblem(name), null)
})
