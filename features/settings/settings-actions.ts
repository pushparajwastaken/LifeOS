'use server'

import { revalidatePath } from 'next/cache'
import { actionSession, field, finisher, type ActionSession, type Finish } from '@/features/pillars/pillar-actions-kit'
import { layoutSchema } from './preferences-domain'
import { changePreferences } from './preferences-service'
import { profileInputSchema, sharingInputSchema } from './settings-domain'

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

/** Turns the simpler layout on or off. */
export async function setLayoutAction(formData: FormData): Promise<void> {
  const layout = layoutSchema.safeParse(field(formData, 'layout'))
  if (!layout.success) finish('/settings', 'save-failed')
  const { supabase, userId } = await actionSession()
  const saved = await changePreferences(supabase, userId, { layout: layout.data })
  // Every page has the menu.
  revalidatePath('/', 'layout')
  if (!saved) finish('/settings', 'save-failed')
  finish('/settings', layout.data === 'students' ? 'layout-on' : 'layout-off')
}

// The address names the section, so its message appears there and not at the top of the page.
const finishSharing: Finish = finisher('/settings', '/leaderboard', '/people', '/groups')
const finishAtSharing: (notice: string) => never = (notice) => finishSharing('/settings?section=sharing', notice, '#sharing')

type SharingColumns = { public_name: string; on_leaderboard: boolean; show_subject: boolean }

/** Changes the user's row, or creates it. Not an upsert: that would need the right to change user_id. */
async function saveSharing({ supabase, userId }: ActionSession, values: SharingColumns) {
  const change = () => supabase.from('public_profiles').update(values).eq('user_id', userId).select('user_id').maybeSingle()
  const changed = await change()
  if (changed.error || changed.data) return changed.error
  const { error } = await supabase.from('public_profiles').insert({ user_id: userId, ...values })
  // Another tab created the row in between: this is the user's own row, not a taken name.
  if (error?.code === '23505' && error.message.includes('public_profiles_pkey')) return (await change()).error
  return error
}

/** Saves the public name and what other people may see. */
export async function updateSharingAction(formData: FormData): Promise<void> {
  const parsed = sharingInputSchema.safeParse({
    publicName: field(formData, 'publicName'),
    onLeaderboard: field(formData, 'onLeaderboard') === 'on',
    showSubject: field(formData, 'showSubject') === 'on',
  })
  if (!parsed.success) finishAtSharing('public-name-invalid')
  const { publicName, onLeaderboard, showSubject } = parsed.data
  const error = await saveSharing(await actionSession(), { public_name: publicName, on_leaderboard: onLeaderboard, show_subject: showSubject })
  if (error?.code === '23505') finishAtSharing('public-name-taken')
  if (error?.code === '23514') finishAtSharing('public-name-invalid')
  finishAtSharing(error ? 'save-failed' : 'sharing-saved')
}
