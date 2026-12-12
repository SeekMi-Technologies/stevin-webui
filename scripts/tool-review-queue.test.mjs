import assert from "node:assert/strict"
import test from "node:test"

import { createToolReviewQueue } from "../src/lib/tool-review-queue.ts"

function deferred() {
  let resolve
  let reject
  const promise = new Promise((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

test("coalesces rapid toggles while a save is in flight and sends only one follow-up", async () => {
  const sent = []
  const gates = [deferred(), deferred()]
  let idleCount = 0

  const queue = createToolReviewQueue({
    initialConfirmed: new Set(["a"]),
    send: (batch) => {
      sent.push({
        next: [...batch.next].sort(),
        acknowledge: batch.acknowledge ? [...batch.acknowledge].sort() : undefined,
        dropped: batch.dropped ? [...batch.dropped].sort() : undefined,
      })
      return gates[sent.length - 1].promise
    },
    onRollback: () => {
      assert.fail("should not rollback")
    },
    onIdle: () => {
      idleCount += 1
    },
  })

  queue.enqueue({ next: new Set(["a", "b"]) })
  assert.equal(sent.length, 1)
  assert.equal(queue.isBusy(), true)

  // Two rapid toggles while the first request is still in flight.
  queue.enqueue({ next: new Set(["a", "b", "c"]), acknowledge: ["c"] })
  queue.enqueue({ next: new Set(["b", "c"]), dropped: ["a"] })
  assert.equal(sent.length, 1)

  gates[0].resolve()
  await Promise.resolve()
  await Promise.resolve()

  assert.equal(sent.length, 2)
  assert.deepEqual(sent[1], { next: ["b", "c"], acknowledge: ["c"], dropped: ["a"] })
  assert.equal(idleCount, 0)

  gates[1].resolve()
  await Promise.resolve()
  await Promise.resolve()

  assert.equal(queue.isBusy(), false)
  assert.equal(idleCount, 1)
})

test("rolls back to the last server-confirmed set and drops queued edits on failure", async () => {
  const gates = [deferred(), deferred()]
  let sentCount = 0
  let rolledBack = null
  let rolledError = null
  let idleCount = 0

  const queue = createToolReviewQueue({
    initialConfirmed: new Set(["a"]),
    send: () => {
      sentCount += 1
      return gates[sentCount - 1].promise
    },
    onRollback: (confirmed, err) => {
      rolledBack = [...confirmed].sort()
      rolledError = err
    },
    onIdle: () => {
      idleCount += 1
    },
  })

  queue.enqueue({ next: new Set(["a", "b"]) })
  gates[0].resolve()
  await Promise.resolve()
  await Promise.resolve()

  // Confirmed is now ["a", "b"]. Next edit fails while another edit is queued.
  queue.enqueue({ next: new Set(["a", "b", "c"]) })
  queue.enqueue({ next: new Set(["a", "b", "c", "d"]) })
  gates[1].reject(new Error("forbidden"))
  await Promise.resolve()
  await Promise.resolve()

  assert.equal(sentCount, 2)
  assert.deepEqual(rolledBack, ["a", "b"])
  assert.equal(rolledError.message, "forbidden")
  assert.equal(queue.isBusy(), false)
  assert.equal(idleCount, 2)
})
