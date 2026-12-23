import assert from "node:assert/strict"
import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"
import ts from "typescript"

const src = fileURLToPath(new URL("../src", import.meta.url))
const DICTIONARIES = ["en.ts", "demo/en.ts"]
// Keys no source file spells out, such as one put together at run time. None today.
const KEEP = new Set([])

const files = readdirSync(src, { recursive: true }).map((f) => f.replaceAll(path.sep, "/"))
  .filter((f) => /\.tsx?$/.test(f) && !DICTIONARIES.includes(f))
const parse = (f) => ts.createSourceFile(f, readFileSync(path.join(src, f), "utf8"), ts.ScriptTarget.Latest, true)
const walk = (node, visit) => { visit(node); node.forEachChild((child) => walk(child, visit)) }

const keysOf = (f) => {
  const keys = []
  walk(parse(f), (n) => { if (ts.isPropertyAssignment(n)) keys.push(n.name.text) })
  return keys
}
const [own, demo] = DICTIONARIES.map(keysOf)

// The fixed strings a tr() argument can be: a literal, or either side of a ?:.
const fixed = (n) => ts.isStringLiteralLike(n) ? [n.text]
  : ts.isConditionalExpression(n) ? [...fixed(n.whenTrue), ...fixed(n.whenFalse)]
  : ts.isParenthesizedExpression(n) ? fixed(n.expression) : []

const translated = new Map()
const spelled = new Set()
for (const f of files) walk(parse(f), (n) => {
  if (ts.isStringLiteralLike(n)) spelled.add(n.text)
  else if (ts.isPropertyAssignment(n) && ts.isIdentifier(n.name)) spelled.add(n.name.text)
  if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === "tr" && n.arguments[0])
    for (const key of fixed(n.arguments[0])) translated.set(key, [...(translated.get(key) ?? []), f])
})

test("every fixed string passed to tr() has English", () => {
  const known = new Set([...own, ...demo])
  assert.deepEqual([...translated].filter(([key]) => !known.has(key)), [])
})

test("words the live build shows are not only in the demo's dictionary", () => {
  const live = new Set(own)
  assert.deepEqual([...translated].filter(([key, at]) => !live.has(key) && at.some((f) => !f.startsWith("demo/"))), [])
})

test("every dictionary entry is used", () => {
  assert.deepEqual([...own, ...demo].filter((key) => !spelled.has(key) && !KEEP.has(key)), [])
})

test("no string is translated twice", () => {
  const all = [...own, ...demo]
  assert.deepEqual(all.filter((key, i) => all.indexOf(key) !== i), [])
})
