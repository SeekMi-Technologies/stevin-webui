import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { fileURLToPath } from "node:url"
import { orgOf, payloadOf, tagOf } from "./org-release.mjs"

const SHA = "0123456789abcdef0123456789abcdef01234567"
const DIGEST = "sha256:" + "ab".repeat(32)
const script = fileURLToPath(new URL("./org-release.mjs", import.meta.url))
const workflow = readFileSync(new URL("../.github/workflows/image.yml", import.meta.url), "utf8")
const job = (name) => {
  const start = workflow.indexOf(`\n  ${name}:\n`)
  assert.notEqual(start, -1, name)
  const next = workflow.slice(start + 1).search(/\n  [a-z-]+:\n/)
  return workflow.slice(start, next === -1 ? undefined : start + 1 + next)
}

test("an org/<slug> push names exactly one org", () => {
  assert.equal(orgOf("refs/heads/org/sandbox"), "sandbox")
  assert.equal(orgOf("refs/heads/org/acme-2"), "acme-2")
})

test("anything else is refused, never read as every org", () => {
  for (const ref of [
    undefined, "", "refs/heads/main", "refs/heads/org", "refs/heads/org/", "refs/heads/orgs/sandbox",
    "refs/heads/org/sandbox/fix", "refs/heads/org/Sandbox", "refs/heads/org/-x", "refs/heads/org/a_b",
    "refs/heads/org/*", "refs/heads/org/a b", "refs/tags/org/sandbox", "refs/heads/x/org/sandbox",
  ]) assert.throws(() => orgOf(ref), /not/, String(ref))
})

test("the tag carries the org and the commit", () => {
  assert.equal(tagOf("SeekMi-Technologies", "refs/heads/org/sandbox", SHA),
    "ghcr.io/seekmi-technologies/stevin-webui:org-sandbox-0123456")
  assert.throws(() => tagOf("SeekMi-Technologies", "refs/heads/org/sandbox", "0123456"), /SHA/)
  assert.throws(() => tagOf("", "refs/heads/org/sandbox", SHA), /owner/)
})

test("the payload is the five fields hl-ops expects", () => {
  assert.deepEqual(payloadOf("refs/heads/org/sandbox", SHA, DIGEST, "42"),
    { org: "sandbox", ref: "refs/heads/org/sandbox", sha: SHA, digest: DIGEST, run_id: "42" })
  assert.throws(() => payloadOf("refs/heads/org/sandbox", SHA, "", "42"), /digest/)
  assert.throws(() => payloadOf("refs/heads/org/sandbox", SHA, "sha256:abc", "42"), /digest/)
  assert.throws(() => payloadOf("refs/heads/org/sandbox", SHA, DIGEST, ""), /run id/)
  assert.throws(() => payloadOf("refs/heads/main", SHA, DIGEST, "42"), /not an org/)
})

test("the CLI writes step outputs, and fails loudly on a bad ref", () => {
  const run = (mode, env) => spawnSync(process.execPath, [script, mode], { env, encoding: "utf8" })
  const env = { GITHUB_REPOSITORY_OWNER: "SeekMi-Technologies", GITHUB_REF: "refs/heads/org/sandbox", GITHUB_SHA: SHA, GITHUB_RUN_ID: "42", DIGEST }
  assert.equal(run("tag", env).stdout, "org=sandbox\ntag=ghcr.io/seekmi-technologies/stevin-webui:org-sandbox-0123456\n")
  assert.deepEqual(JSON.parse(run("payload", env).stdout.replace(/^payload=/, "")),
    { org: "sandbox", ref: "refs/heads/org/sandbox", sha: SHA, digest: DIGEST, run_id: "42" })
  const bad = run("tag", { ...env, GITHUB_REF: "refs/heads/org/a/b" })
  assert.equal(bad.status, 1)
  assert.equal(bad.stdout, "")
  assert.match(bad.stderr, /NOT DEPLOYED/)
  assert.equal(run("payload", { ...env, DIGEST: "" }).status, 1)
})

test("the workflow keeps org pushes off the fleet path and main off the org path", () => {
  assert.match(workflow, /branches: \["main", "org\/\*"\]/)
  for (const name of ["image", "rollout"]) {
    assert.match(job(name), /if: github\.event_name == 'push' && github\.ref == 'refs\/heads\/main'/)
    assert.doesNotMatch(job(name), /webui-org-release/)
  }
  for (const name of ["org-image", "org-rollout"]) {
    assert.match(job(name), /if: github\.event_name == 'push' && startsWith\(github\.ref, 'refs\/heads\/org\/'\)/)
    assert.doesNotMatch(job(name), /event-type: webui-release\b/)
  }
  assert.match(job("org-rollout"), /needs: \[check, org-image\]/)
  assert.match(job("org-rollout"), /event-type: webui-org-release/)
})
