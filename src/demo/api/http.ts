import { ApiError } from "@/lib/api"

export type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE"
// One area's answers: the path's parts after /api, its query, and the body. undefined = not mine.
export type Handler = (method: Method, parts: string[], query: URLSearchParams, body: Record<string, unknown>) => unknown

export const notFound = (): never => { throw new ApiError(404, "Not found") }

const DAY = 86_400_000
// A moment some days back at a wall-clock time, never later than now.
export function at(daysAgo: number, time = "09:00"): string {
  const date = new Date(Date.now() - daysAgo * DAY)
  const [h, m] = time.split(":").map(Number)
  date.setHours(h, m, 0, 0)
  if (date.getTime() > Date.now()) date.setTime(Date.now() - 20 * 60_000)
  return date.toISOString()
}
