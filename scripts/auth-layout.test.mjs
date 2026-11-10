import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

test("auth shell centers its group with upward bias and safe scroll padding", () => {
  const source = readFileSync(new URL("../src/pages/auth.tsx", import.meta.url), "utf8")
  const shell = source.slice(source.indexOf("function AuthShell("), source.indexOf("function LoginHeading("))
  for (const token of ["min-h-svh", "flex-col", "justify-center", "pt-[max(40px,6vh)]", "pb-[max(40px,12vh)]"]) {
    assert.ok(shell.includes(token), token)
  }
  assert.doesNotMatch(shell, /13vh|overflow-hidden|h-screen/)
})
