'use server'

import { redirect } from 'next/navigation'
import { disconnectCurrentGoogleCalendar } from '@/features/calendar/calendar-service'
import { field, finisher, type Finish } from '@/features/pillars/pillar-actions-kit'
import { requireUser } from '@/lib/page-session'
import { classifyAuth } from '@/lib/supabase/route-decision'

const finish: Finish = finisher('/settings')
// No jump to the form: the message is at the top of a long page, and it says whether the account still exists.
const stop: (notice: string) => never = (notice) => finish('/settings', notice)

/** Deletes the signed-in user and every record they own. The password is asked for again, so an open browser is not enough. */
export async function deleteAccountAction(formData: FormData): Promise<void> {
  if (field(formData, 'confirm') !== 'delete') stop('delete-confirm')
  const password = field(formData, 'password')
  const { supabase, user } = await requireUser()
  if (!password || !user.email) stop('account-password')
  const { error: signInError } = await supabase.auth.signInWithPassword({ email: user.email ?? '', password })
  if (signInError) stop(classifyAuth(null, signInError) === 'unavailable' ? 'account-unavailable' : 'account-password')

  // Google's permission is kept outside the database, so it is given back first. A failure there must not keep
  // someone from leaving: the last page then says how to remove LifeOS in the Google account.
  const { data: connection } = await supabase.from('habit_calendar_connections').select('user_id').eq('user_id', user.id).maybeSingle()
  let calendarLeft = false
  if (connection) await disconnectCurrentGoogleCalendar().catch(() => { calendarLeft = true })

  const { data: deleted, error } = await supabase.rpc('lifeos_delete_own_account')
  if (error || !deleted) {
    console.error('An account could not be deleted.', error?.code)
    stop('account-delete-failed')
  }
  // The account is gone, so this only clears the browser's cookies.
  await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined)
  redirect(`/delete-account?done=1${calendarLeft ? '&calendar=1' : ''}`)
}
