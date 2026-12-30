'use server'

import { revalidatePath } from 'next/cache'
import { getCommandSession } from '@/features/search/command-session'
import { deviceTimeZone } from './settings-domain'

/**
 * Gives a new profile the timezone of the user's device. A profile that was ever changed keeps what it has, because
 * its UTC may be a choice. `failed` means nothing was decided, so the browser may try again.
 */
export async function saveDeviceTimeZoneAction(reported: string): Promise<'saved' | 'kept' | 'failed'> {
  const timeZone = deviceTimeZone(reported)
  if (!timeZone) return 'kept'
  const session = await getCommandSession()
  if (!session.ok) return 'failed'
  const { supabase, userId } = session

  const { data: profile, error } = await supabase.from('profiles').select('timezone,created_at,updated_at').eq('id', userId).maybeSingle()
  if (error || !profile) return 'failed'
  // The database sets both times to the same moment when it creates the row, and updated_at on every change.
  if (profile.timezone !== 'UTC' || profile.updated_at !== profile.created_at) return 'kept'

  // updated_at again, so a choice saved in Settings since the read is not overwritten.
  const { data: saved, error: saveError } = await supabase.from('profiles').update({ timezone: timeZone })
    .eq('id', userId).eq('timezone', 'UTC').eq('updated_at', profile.updated_at).select('id').maybeSingle()
  if (saveError) return 'failed'
  if (!saved) return 'kept'
  // Every page works out its dates from the timezone.
  revalidatePath('/', 'layout')
  return 'saved'
}
