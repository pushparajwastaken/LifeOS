import 'server-only'

import type { createClient } from '@/lib/supabase/server'
import { readPreferences, type Preferences } from './preferences-domain'

type Supabase = Awaited<ReturnType<typeof createClient>>

/**
 * Changes some preferences and keeps the rest, including keys this version doesn't know. The row must be unchanged
 * since it was read, so two tabs can't undo each other; it tries once more if it did change. False: nothing was saved.
 */
export async function changePreferences(supabase: Supabase, userId: string, change: Partial<Preferences> | ((current: Preferences) => Partial<Preferences>)): Promise<boolean> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const { data: profile, error } = await supabase.from('profiles').select('preferences,updated_at').eq('id', userId).maybeSingle()
    if (error || !profile) return false
    const changed = typeof change === 'function' ? change(readPreferences(profile.preferences)) : change
    const { data: saved, error: saveError } = await supabase.from('profiles')
      .update({ preferences: { ...profile.preferences, ...changed } })
      .eq('id', userId).eq('updated_at', profile.updated_at).select('id').maybeSingle()
    if (saveError) return false
    if (saved) return true
  }
  return false
}
