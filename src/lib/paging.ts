// How a list of `total` rows splits into pages of `size`. A tail of half a page or less joins
// the page before it: 11 rows are one page and 25 are 10 and 15, so nobody turns a page for
// the last two or three rows. The last page holds from half a page to a page and a half.
export function pageCount(total: number, size: number): number {
  const full = Math.floor(total / size)
  const tail = total % size
  return Math.max(1, full + (tail > size / 2 ? 1 : 0))
}

// The rows of page `page` (from 1), as [start, end).
export function pageSpan(page: number, total: number, size: number): [number, number] {
  const start = (page - 1) * size
  return [start, page >= pageCount(total, size) ? total : start + size]
}
