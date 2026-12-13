import assert from "node:assert/strict"
import test from "node:test"

import {
  mergeUploadedRefs,
  normalizeSkillRefPath,
  skillReadableMain,
  suggestUniqueRefPath,
  validateSkillRefs,
} from "../src/lib/skills.ts"

test("skillReadableMain uses body when read-only even if content is empty string", () => {
  assert.equal(
    skillReadableMain({ writable: false, content: "", body: "# Skill instructions\nRead-only body." }),
    "# Skill instructions\nRead-only body.",
  )
  assert.equal(
    skillReadableMain({ writable: false, content: "# Ignored source", body: "# Reader body" }),
    "# Reader body",
  )
})

test("skillReadableMain uses content when writable and falls back to body when content is empty", () => {
  assert.equal(
    skillReadableMain({ writable: true, content: "---\nname: demo\n---\n# Full source", body: "# Body" }),
    "---\nname: demo\n---\n# Full source",
  )
  assert.equal(
    skillReadableMain({ writable: true, content: "", body: "# Fallback body" }),
    "# Fallback body",
  )
})

test("validateSkillRefs rejects duplicate normalized paths and unnamed files instead of silently overwriting", () => {
  assert.equal(normalizeSkillRefPath("  ./references//notes.md  "), "references/notes.md")

  const res = validateSkillRefs([
    { key: 1, name: "references/notes.md", text: "first" },
    { key: 2, name: " references/notes.md ", text: "second" },
    { key: 3, name: "   ", text: "unsaved unnamed content" },
  ])

  assert.equal(res.ok, false)
  assert.equal(res.files, null)
  assert.equal(res.issuesByKey[1]?.kind, "duplicate")
  assert.equal(res.issuesByKey[2]?.kind, "duplicate")
  assert.equal(res.issuesByKey[3]?.kind, "empty")
})

test("validateSkillRefs serializes unique normalized paths cleanly once conflicts are resolved", () => {
  const res = validateSkillRefs([
    { key: 1, name: " references/a.md ", text: "alpha" },
    { key: 2, name: "references/b.md", text: "beta" },
  ])

  assert.equal(res.ok, true)
  assert.deepEqual(res.files, {
    "references/a.md": "alpha",
    "references/b.md": "beta",
  })
})

test("mergeUploadedRefs supports explicit rename and replace conflict resolutions", () => {
  let seq = 10
  const nextKey = () => ++seq
  const existing = [{ key: 1, name: "references/spec.md", text: "original" }]

  assert.equal(
    suggestUniqueRefPath("references/spec.md", new Set(["references/spec.md", "references/spec-2.md"])),
    "references/spec-3.md",
  )

  const renamed = mergeUploadedRefs(
    existing,
    [{ name: "references/spec.md", text: "new copy" }],
    "rename",
    nextKey,
  )
  assert.equal(renamed.refs.length, 2)
  assert.equal(renamed.refs[0].text, "original")
  assert.equal(renamed.refs[1].name, "references/spec-2.md")
  assert.equal(renamed.refs[1].text, "new copy")

  const replaced = mergeUploadedRefs(
    existing,
    [{ name: "references/spec.md", text: "replaced content" }],
    "replace",
    nextKey,
  )
  assert.equal(replaced.refs.length, 1)
  assert.equal(replaced.refs[0].key, 1)
  assert.equal(replaced.refs[0].text, "replaced content")
})
