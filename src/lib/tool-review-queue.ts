export type ToolReviewUpdate = {
  next: Set<string>
  acknowledge?: string[]
  dropped?: string[]
}

export type ToolReviewQueue = {
  enqueue: (update: ToolReviewUpdate) => void
  syncConfirmed: (confirmed: Set<string>) => void
  isBusy: () => boolean
}

type PendingBatch = {
  next: Set<string>
  acknowledge: Set<string>
  dropped: Set<string>
}

/**
 * Serializes full-set tool review saves so rapid toggles update UI immediately
 * without disabling sibling switches, coalesces queued edits into one follow-up
 * request, and rolls back to the last server-confirmed set if a save fails.
 */
export function createToolReviewQueue(opts: {
  initialConfirmed: Set<string>
  send: (batch: ToolReviewUpdate) => Promise<unknown>
  onRollback: (confirmed: Set<string>, error: unknown) => void
  onIdle: () => void
}): ToolReviewQueue {
  let confirmed = new Set(opts.initialConfirmed)
  let inFlight = false
  let pending: PendingBatch | null = null

  const flush = () => {
    if (inFlight || !pending) return
    const batch = pending
    pending = null
    inFlight = true

    const payload: ToolReviewUpdate = {
      next: new Set(batch.next),
      acknowledge: batch.acknowledge.size ? [...batch.acknowledge] : undefined,
      dropped: batch.dropped.size ? [...batch.dropped] : undefined,
    }

    void opts.send(payload).then(
      () => {
        confirmed = new Set(payload.next)
        inFlight = false
        if (pending) {
          flush()
        } else {
          opts.onIdle()
        }
      },
      (error) => {
        pending = null
        inFlight = false
        opts.onRollback(new Set(confirmed), error)
        opts.onIdle()
      },
    )
  }

  return {
    enqueue(update) {
      if (!pending) {
        pending = {
          next: new Set(update.next),
          acknowledge: new Set(update.acknowledge ?? []),
          dropped: new Set(update.dropped ?? []),
        }
      } else {
        pending.next = new Set(update.next)
        for (const name of update.acknowledge ?? []) {
          pending.acknowledge.add(name)
          pending.dropped.delete(name)
        }
        for (const name of update.dropped ?? []) {
          pending.dropped.add(name)
          pending.acknowledge.delete(name)
        }
      }
      flush()
    },
    syncConfirmed(nextConfirmed) {
      if (!inFlight && !pending) {
        confirmed = new Set(nextConfirmed)
      }
    },
    isBusy() {
      return inFlight || pending !== null
    },
  }
}
