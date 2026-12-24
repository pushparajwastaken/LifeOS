// Reads results that can be longer than the API row cap (`max_rows` in supabase/config.toml): a single request
// is silently cut at that cap, whatever its `.limit()` says. Pure TypeScript, so node:test loads it directly.

/** Must not exceed `max_rows`, or a full page would look like the last one. */
export const PAGE_SIZE = 1000

type PagedQuery = PromiseLike<{ data: unknown[] | null; error: unknown }> & {
  order(column: string, options?: { ascending?: boolean }): PagedQuery
  range(from: number, to: number): PagedQuery
}

export type AllRows = {
  data: unknown[]
  /** The first failed page's error; `data` then holds only the pages before it. */
  error: unknown
  /** True only when more than `max` rows matched, so some were left out. */
  truncated: boolean
}

/**
 * Loads every row of a query, up to `max`. `query` must build a new query each time it is called. `key` is the
 * table's unique key: it is added as the last sort column so no row is repeated or skipped between pages.
 */
export async function fetchAllRows(query: () => unknown, { max, key = ['id'] }: { max: number; key?: readonly string[] }): Promise<AllRows> {
  const rows: unknown[] = []
  // One row beyond `max` is requested, to know whether anything was left out.
  while (rows.length <= max) {
    let page = query() as PagedQuery
    for (const column of key) page = page.order(column, { ascending: true })
    const size = Math.min(PAGE_SIZE, max + 1 - rows.length)
    const { data, error } = await page.range(rows.length, rows.length + size - 1)
    if (error) return { data: rows, error, truncated: false }
    for (const row of data ?? []) rows.push(row)
    if (!data || data.length < size) break
  }
  return { data: rows.slice(0, max), error: null, truncated: rows.length > max }
}
