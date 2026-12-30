import type { SupabaseClient } from '@supabase/supabase-js'
import { utcToZonedParts } from '@/features/learning/learning-domain'
import { requireProfile } from '@/lib/profile'

/** The day and time it is for this person: LifeOS follows the timezone in the profile, not the phone's. */
export async function clock(client: SupabaseClient, userId: string) {
  const { timeZone } = await requireProfile(client, userId)
  const { date: today, time: nowTime } = utcToZonedParts(new Date().toISOString(), timeZone)
  return { timeZone, today, nowTime }
}

/** A date and time as people read them, in the profile's timezone. */
export const moment = (iso: string, timeZone: string, parts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) =>
  new Intl.DateTimeFormat('en-US', { timeZone, ...parts }).format(new Date(iso))
