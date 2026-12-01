// The image tag and hl-ops dispatch payload for a push to org/<slug>. Used by
// .github/workflows/image.yml; exits non-zero (nothing built, nothing dispatched) on any ref
// that is not exactly org/<slug>, so a bad branch name can never mean "every org".
import { pathToFileURL } from "node:url"

const SLUG = /^[a-z0-9][a-z0-9-]*$/
const SHA = /^[0-9a-f]{40}$/
const DIGEST = /^sha256:[0-9a-f]{64}$/

export function orgOf(ref) {
  const prefix = "refs/heads/org/"
  if (typeof ref !== "string" || !ref.startsWith(prefix)) throw new Error(`'${ref}' is not an org/<slug> branch`)
  const org = ref.slice(prefix.length)
  if (!SLUG.test(org)) throw new Error(`'${ref}' is not org/<slug>: the slug must match ${SLUG.source}`)
  return org
}

export function tagOf(owner, ref, sha) {
  if (!SHA.test(sha ?? "")) throw new Error(`'${sha}' is not a full commit SHA`)
  if (!owner) throw new Error("no repository owner")
  return `ghcr.io/${owner.toLowerCase()}/stevin-webui:org-${orgOf(ref)}-${sha.slice(0, 7)}`
}

export function payloadOf(ref, sha, digest, runId) {
  if (!SHA.test(sha ?? "")) throw new Error(`'${sha}' is not a full commit SHA`)
  if (!DIGEST.test(digest ?? "")) throw new Error(`'${digest}' is not an image digest`)
  if (!/^[1-9][0-9]*$/.test(runId ?? "")) throw new Error(`'${runId}' is not a run id`)
  return { org: orgOf(ref), ref, sha, digest, run_id: runId }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const { GITHUB_REPOSITORY_OWNER, GITHUB_REF, GITHUB_SHA, GITHUB_RUN_ID, DIGEST: digest } = process.env
  try {
    if (process.argv[2] === "tag") {
      console.log(`org=${orgOf(GITHUB_REF)}`)
      console.log(`tag=${tagOf(GITHUB_REPOSITORY_OWNER, GITHUB_REF, GITHUB_SHA)}`)
    } else if (process.argv[2] === "payload") {
      console.log(`payload=${JSON.stringify(payloadOf(GITHUB_REF, GITHUB_SHA, digest, GITHUB_RUN_ID))}`)
    } else throw new Error("usage: org-release.mjs tag|payload")
  } catch (error) {
    console.error(`::error::NOT DEPLOYED: ${error.message}`)
    process.exit(1)
  }
}
