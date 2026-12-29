import 'server-only'

import type { createClient } from '@/lib/supabase/server'

type Supabase = Awaited<ReturnType<typeof createClient>>

export type SharingProfile = { profileId: string; publicName: string; onLeaderboard: boolean; showSubject: boolean }

/** The user's own sharing choices, or null before the first save. Throws when they can't be read: null means "off". */
export async function getSharingProfile(supabase: Supabase, userId: string): Promise<SharingProfile | null> {
  const { data, error } = await supabase.from('public_profiles').select('profile_id,public_name,on_leaderboard,show_subject').eq('user_id', userId).maybeSingle()
  if (error) throw new Error('The sharing choices could not be read.')
  return data ? { profileId: data.profile_id, publicName: data.public_name, onLeaderboard: data.on_leaderboard, showSubject: data.show_subject } : null
}
