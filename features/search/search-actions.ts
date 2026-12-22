'use server'

import { getCommandSession } from './command-session'
import { cleanSearchText, type SearchResponse } from './search-domain'
import { searchRecords } from './search-service'

export type SearchOutcome = { ok: true; response: SearchResponse } | { ok: false; reason: 'signed-out' | 'unavailable' }

export async function searchEverythingAction(input: string): Promise<SearchOutcome> {
  const query = cleanSearchText(input)
  if (!query) return { ok: true, response: { query, sources: [] } }
  const session = await getCommandSession()
  if (!session.ok) return session
  return { ok: true, response: await searchRecords(session.supabase, session.userId, query) }
}
