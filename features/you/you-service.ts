import 'server-only'

import type { createClient } from '@/lib/supabase/server'
import { TOOLS } from './tools-domain'

type Supabase = Awaited<ReturnType<typeof createClient>>

/** The addresses of the tools this user has records in. Throws when a table can't be read. */
export async function getToolsInUse(supabase: Supabase, userId: string): Promise<Set<string>> {
  const found = await Promise.all(TOOLS.flatMap((tool) => tool.sources.map(async (table) => {
    const { data, error } = await supabase.from(table).select('id').eq('user_id', userId).limit(1)
    if (error) throw new Error(`The table ${table} could not be read.`)
    return data.length ? [tool.href] : []
  })))
  return new Set(found.flat())
}
