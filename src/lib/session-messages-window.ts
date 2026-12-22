// Ordered, deduplicated message window for live session transcripts.
// Prevents boundary messages from disappearing when polling returns a newer sliding window
// after the user has already loaded earlier pages, and bridges gaps if >1 page of new
// messages arrived between polls.

export type MessageWithId = { id: number }

export type MessagePage<T extends MessageWithId> = {
  messages: T[]
  earlier_before_id: number | null
}

export type MessageWindow<T extends MessageWithId> = {
  messages: T[]
  earlierCursor: number | null
  initialized: boolean
}

export function createMessageWindow<T extends MessageWithId>(): MessageWindow<T> {
  return { messages: [], earlierCursor: null, initialized: false }
}

export function mergeMessagesById<T extends MessageWithId>(existing: readonly T[], incoming: readonly T[]): T[] {
  if (!existing.length && !incoming.length) return []
  const byId = new Map<number, T>()
  for (const m of existing) byId.set(m.id, m)
  for (const m of incoming) byId.set(m.id, m)
  return Array.from(byId.values()).sort((a, b) => a.id - b.id)
}

export function applyEarlierPage<T extends MessageWithId>(
  window: MessageWindow<T>,
  page: MessagePage<T>,
): MessageWindow<T> {
  return {
    messages: mergeMessagesById(window.messages, page.messages),
    earlierCursor: page.earlier_before_id,
    initialized: true,
  }
}

export function applyLatestPage<T extends MessageWithId>(
  window: MessageWindow<T>,
  page: MessagePage<T>,
): { window: MessageWindow<T>; gapCursor: number | null; knownMaxId: number | null } {
  if (!window.initialized || window.messages.length === 0) {
    return {
      window: {
        messages: mergeMessagesById([], page.messages),
        earlierCursor: page.earlier_before_id,
        initialized: true,
      },
      gapCursor: null,
      knownMaxId: null,
    }
  }

  const knownMaxId = window.messages[window.messages.length - 1].id
  const incomingMinId = page.messages.length > 0
    ? page.messages.reduce((min, m) => (m.id < min ? m.id : min), page.messages[0].id)
    : null

  const hasGap = incomingMinId !== null && incomingMinId > knownMaxId && page.earlier_before_id != null
  return {
    window: {
      messages: mergeMessagesById(window.messages, page.messages),
      // Always preserve the earliest cursor the user has reached.
      earlierCursor: window.earlierCursor,
      initialized: true,
    },
    gapCursor: hasGap ? page.earlier_before_id : null,
    knownMaxId: hasGap ? knownMaxId : null,
  }
}

// The user may load earlier pages while a gap is being filled: keep those and their cursor.
export function commitReconciled<T extends MessageWithId>(
  current: MessageWindow<T>,
  reconciled: MessageWindow<T>,
): MessageWindow<T> {
  if (!current.initialized || current.messages.length === 0) return reconciled
  return {
    messages: mergeMessagesById(current.messages, reconciled.messages),
    earlierCursor: current.earlierCursor,
    initialized: true,
  }
}

export async function reconcileLatestWithGapFill<T extends MessageWithId>(
  window: MessageWindow<T>,
  latestPage: MessagePage<T>,
  fetchBefore: (beforeId: number) => Promise<MessagePage<T>>,
  maxBridgePages = 20,
): Promise<MessageWindow<T>> {
  const first = applyLatestPage(window, latestPage)
  let next = first.window
  let cursor = first.gapCursor
  const knownMaxId = first.knownMaxId

  if (cursor == null || knownMaxId == null) return next

  for (let i = 0; i < maxBridgePages && cursor != null; i += 1) {
    const bridge = await fetchBefore(cursor)
    if (!bridge.messages.length) break
    next = {
      ...next,
      messages: mergeMessagesById(next.messages, bridge.messages),
    }
    const bridgeMinId = bridge.messages.reduce((min, m) => (m.id < min ? m.id : min), bridge.messages[0].id)
    if (bridgeMinId <= knownMaxId) break
    const nextCursor = bridge.earlier_before_id
    if (nextCursor == null || nextCursor >= cursor) break
    cursor = nextCursor
  }

  return next
}
