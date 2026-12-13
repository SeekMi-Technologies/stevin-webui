import assert from "node:assert/strict"
import test from "node:test"

import { skillReadableMain } from "../src/lib/skills.ts"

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
