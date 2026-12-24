import 'server-only'

import { normalizeTimeZone } from '@/features/habits/habit-domain'
import { createClient } from '@/lib/supabase/server'

type Supabase = Awaited<ReturnType<typeof createClient>>
export type CommandSession = { ok: true; supabase: Supabase; userId: string } | { ok: false; reason: 'signed-out' | 'unavailable' }

/** The signed-in user for the search and add dialog. Unlike getPageSession it never redirects, which would lose typed text. */
export async function getCommandSession(): Promise<CommandSession> {
  const supabase = await createClient()
  const { data: { user }, error } = await supabase.auth.getUser()
  if (user) return { ok: true, supabase, userId: user.id }
  return { ok: false, reason: error?.name === 'AuthRetryableFetchError' ? 'unavailable' : 'signed-out' }
}

/** The profile timezone, or null when it could not be read. Falling back to UTC could save the wrong day. */
export async function readTimeZone(supabase: Supabase, userId: string): Promise<string | null> {
  const { data, error } = await supabase.from('profiles').select('timezone').eq('id', userId).maybeSingle()
  return error ? null : normalizeTimeZone(data?.timezone)
}
