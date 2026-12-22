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
  assert.deepEqual(lib.splitExtension("report..pdf"), { stem: "report.", extension: ".pdf" })
  for (const whole of ["README", ".env", "draft.", ""]) assert.deepEqual(lib.splitExtension(whole), { stem: whole, extension: "" })
})

test("saving an untouched name is not a rename", () => {
  assert.ok(lib.sameName("report ", "report ") && lib.sameName(" report ", "report"))
  assert.ok(!lib.sameName("report", "report ") && !lib.sameName("Q3", "report"))
})

test("a name core would refuse is caught before it is sent", () => {
  for (const name of ["", "  ", "..", " . "]) assert.equal(lib.nameProblem(name), "empty")
  for (const name of ["a/b", "a\\b", "a\tb"]) assert.equal(lib.nameProblem(name), "characters")
  for (const name of ["周会", " v2.0 ", "a-b (1)"]) assert.equal(lib.nameProblem(name), null)
})

test("a name past core's length limit is caught", () => {
  assert.equal(lib.nameProblem("x".repeat(200)), null)
  assert.equal(lib.nameProblem("x".repeat(201)), "long")
  assert.equal(lib.nameProblem("😀".repeat(200)), null)
})
