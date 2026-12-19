export type NetworkConnectionLike = {
  saveData?: boolean
  effectiveType?: string
}

export type NavigatorLike = {
  onLine?: boolean
  connection?: NetworkConnectionLike
}

const SLOW_EFFECTIVE_TYPES = new Set(["slow-2g", "2g"])

/**
 * Returns whether background idle chunk prefetching should run.
 * Skips offline clients, explicit Save-Data mode, and 2G / slow-2G connections.
 */
export function shouldIdlePrefetch(nav?: NavigatorLike | null): boolean {
  const n = nav === undefined ? (typeof navigator !== "undefined" ? (navigator as NavigatorLike) : null) : nav
  if (!n) return true
  if (n.onLine === false) return false
  const conn = n.connection
  if (conn?.saveData) return false
  if (conn?.effectiveType && SLOW_EFFECTIVE_TYPES.has(conn.effectiveType)) return false
  return true
}

/**
 * Runs async tasks with a strict upper bound on concurrent in-flight work.
 */
export async function runBoundedQueue(
  tasks: readonly (() => Promise<void>)[],
  concurrency = 2,
): Promise<void> {
  if (!tasks.length) return
  const limit = Math.max(1, Math.min(concurrency, tasks.length))
  let next = 0
  const worker = async () => {
    while (next < tasks.length) {
      const task = tasks[next++]
      await task()
    }
  }
  await Promise.all(Array.from({ length: limit }, worker))
}
