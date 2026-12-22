'use server'

import { revalidatePath } from 'next/cache'
import { actionSession, field, finisher, type Finish } from '@/features/pillars/pillar-actions-kit'
import { profileInputSchema } from './settings-domain'

const finish: Finish = finisher('/settings')

/** Saves the display name and timezone of the signed-in user's own profile row. */
export async function updateProfileAction(formData: FormData): Promise<void> {
  const parsed = profileInputSchema.safeParse({ displayName: field(formData, 'displayName'), timeZone: field(formData, 'timeZone') })
  if (!parsed.success) finish('/settings', 'profile-invalid', '#profile')
  const { supabase, userId } = await actionSession()
  const { data, error } = await supabase.from('profiles')
    .update({ display_name: parsed.data.displayName, timezone: parsed.data.timeZone })
    .eq('id', userId).select('id').maybeSingle()
  // Every page reads the name and timezone, so refresh the whole app.
  revalidatePath('/', 'layout')
  finish('/settings', error || !data ? 'save-failed' : 'profile-saved', '#profile')
}
