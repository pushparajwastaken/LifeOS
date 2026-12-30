// Search over the phone's own data, with the website's sources, ranking and links. No React Native imports.
import type { SupabaseClient } from '@supabase/supabase-js'
import { SEARCH_LIMITS, SEARCH_SOURCES, cleanSearchText, likePattern, toHits, type SearchResponse, type SearchRow } from '@/features/search/search-domain'

export async function search(client: SupabaseClient, userId: string, text: string): Promise<SearchResponse> {
  const query = cleanSearchText(text)
  if (!query) return { query, sources: [] }
  return {
    query,
    sources: await Promise.all(SEARCH_SOURCES.map(async (source) => {
      const columns = ['id', source.titleColumn, source.detailColumn].filter(Boolean).join(',')
      const { data, error } = await client.from(source.table).select(columns).eq('user_id', userId)
        .ilike(source.titleColumn, likePattern(query)).order('updated_at', { ascending: false }).limit(SEARCH_LIMITS.fetch)
      if (error) return { type: source.type, items: [], more: false, failed: true }
      const found = toHits(source, (data ?? []) as unknown as SearchRow[], query)
      // Tasks have a page of their own in the app.
      return source.type === 'task' ? { ...found, items: found.items.map((item) => ({ ...item, href: `/tasks/${item.id}` })) } : found
    })),
  }
}
