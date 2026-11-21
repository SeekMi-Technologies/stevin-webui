import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import test from "node:test"
import ts from "typescript"

const source = await readFile(new URL("../src/lib/paging.ts", import.meta.url), "utf8")
const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext } })
const { pageCount, pageSpan } = await import("data:text/javascript;base64," + Buffer.from(outputText).toString("base64"))

test("a short tail joins the page before it", () => {
  const pages = (total) => Array.from({ length: pageCount(total, 10) }, (_, i) => { const [a, b] = pageSpan(i + 1, total, 10); return b - a })
  assert.deepEqual(pages(0), [0])
  assert.deepEqual(pages(7), [7])
  assert.deepEqual(pages(10), [10])
  assert.deepEqual(pages(11), [11])
  assert.deepEqual(pages(13), [13])
  assert.deepEqual(pages(15), [15])
  assert.deepEqual(pages(16), [10, 6])
  assert.deepEqual(pages(20), [10, 10])
  assert.deepEqual(pages(21), [10, 11])
  assert.deepEqual(pages(25), [10, 15])
  assert.deepEqual(pages(26), [10, 10, 6])
  assert.deepEqual(pages(30), [10, 10, 10])
})

test("every row is on exactly one page", () => {
  for (let total = 0; total <= 60; total++) {
    let next = 0
    for (let page = 1; page <= pageCount(total, 10); page++) {
      const [start, end] = pageSpan(page, total, 10)
      assert.equal(start, next)
      next = end
    }
    assert.equal(next, total)
  }
})
