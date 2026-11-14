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

test("workspace helpers share a centered wrapping row without question prefixes", () => {
  const source = readFileSync(new URL("../src/pages/auth.tsx", import.meta.url), "utf8")
  const row = source.slice(source.indexOf('<p className="flex flex-wrap'), source.indexOf('</p>', source.indexOf('<p className="flex flex-wrap')))
  for (const token of ["justify-center", "whitespace-nowrap", 'marketingUrl("/signin")', 'marketingUrl("/get-started")', 'tr("登录其他工作区")', 'tr("创建新工作区")', '<span aria-hidden="true">·</span>']) {
    assert.ok(row.includes(token), token)
  }
  assert.doesNotMatch(source, /tr\("不是你的工作区？"\)|tr\("需要新工作区？"\)/)
})

test("login shows the password form first, with the email code a link away", () => {
  const source = readFileSync(new URL("../src/pages/auth.tsx", import.meta.url), "utf8")
  for (const token of ['useState<LoginMethod>(params.get("email") ? "code" : "password")', 'switchMethod("code")', 'switchMethod("password")', 'tr("忘记密码？用验证码登录")', 'tr("改用密码登录")', 'autoComplete="current-password"', 'autoComplete="username"', "passwordLogin(", "completeSignIn(", 'err.status === 429']) {
    assert.ok(source.includes(token), token)
  }
  assert.doesNotMatch(source, /TabsTrigger/)
})
