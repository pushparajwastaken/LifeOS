import type { createClient } from '@/lib/supabase/server'
import { SEARCH_LIMITS, SEARCH_SOURCES, likePattern, toHits, type SearchResponse, type SearchRow, type SearchSource, type SourceResult } from './search-domain'

type Supabase = Awaited<ReturnType<typeof createClient>>

/** One slow source must not hold back the rest; it is reported as failed instead. */
const SOURCE_TIMEOUT_MS = 6000

async function searchSource(supabase: Supabase, userId: string, source: SearchSource, query: string): Promise<SourceResult> {
  const columns = ['id', source.titleColumn, source.detailColumn].filter(Boolean).join(',')
  try {
    const { data, error } = await supabase.from(source.table).select(columns).eq('user_id', userId)
      .ilike(source.titleColumn, likePattern(query))
      .order('updated_at', { ascending: false })
      .limit(SEARCH_LIMITS.fetch)
      .abortSignal(AbortSignal.timeout(SOURCE_TIMEOUT_MS))
    if (!error) return toHits(source, (data ?? []) as unknown as SearchRow[], query)
    console.error('Search source failed', source.table, error.code)
  } catch {
    console.error('Search source failed', source.table)
  }
  return { type: source.type, items: [], more: false, failed: true }
}

export async function searchRecords(supabase: Supabase, userId: string, query: string): Promise<SearchResponse> {
  return { query, sources: await Promise.all(SEARCH_SOURCES.map((source) => searchSource(supabase, userId, source, query))) }
}
