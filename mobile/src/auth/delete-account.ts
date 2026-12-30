// Deleting the account from the phone. No React Native imports, so node:test loads it.
import type { SupabaseClient } from '@supabase/supabase-js'
import { messageFor } from './sign-in-rules'
import type { AppUser, NeonAuth } from './neon-auth'

export type DeleteResult = { deleted: true; calendarLeft: boolean } | { deleted: false; message: string }
type Options = { auth: Pick<NeonAuth, 'signIn' | 'getUser' | 'getToken'>; remote: SupabaseClient; user: AppUser; password: string; siteOrigin: string; fetch: typeof fetch }

const kept = (message: string): DeleteResult => ({ deleted: false, message })
const OFFLINE = 'LifeOS could not be reached, so your account was not deleted. Check your connection and try again.'

/** Asks for the password again, gives back Google's permission, then deletes the account and every record on the server. */
export async function deleteAccount({ auth, remote, user, password, siteOrigin, fetch: send }: Options): Promise<DeleteResult> {
  const { error: signInError } = await auth.signIn(user.email, password)
  if (signInError) {
    if (signInError.code === 'unavailable') return kept(OFFLINE)
    return kept(signInError.status === 401 ? 'That password is not right. Your account was not deleted.' : messageFor('in', signInError))
  }
  // The deletion acts on whoever is signed in, so make sure that is the person whose data is on this phone.
  const { user: signedIn, error: userError } = await auth.getUser()
  if (userError || signedIn?.id !== user.id) return kept(OFFLINE)

  const { data: calendar, error: calendarError } = await remote.from('habit_calendar_connections').select('user_id').maybeSingle()
  if (calendarError) return kept(OFFLINE)
  const calendarLeft = calendar ? !(await releaseCalendar()) : false

  const { data, error, status } = await remote.rpc('lifeos_delete_own_account')
  if (!error && data === true) return { deleted: true, calendarLeft }
  console.warn('The account could not be deleted.', error?.code ?? 'refused')
  // Status 0 means no answer came back, and by then the server may already have done it.
  return kept(error && status === 0
    ? 'The connection was lost before LifeOS answered, so your account may already be deleted. Try again. If your password is refused, it is gone and you can sign out.'
    : 'Your account could not be deleted, and your records are still there. Try again in a moment.')

  /** Only the website can do this. A failure must not keep someone from leaving, so it is reported at the end. */
  async function releaseCalendar(): Promise<boolean> {
    const { token } = await auth.getToken()
    const response = await send(`${siteOrigin}/auth/calendar-access`, { method: 'DELETE', credentials: 'omit', headers: { Authorization: `Bearer ${token}` } }).catch(() => null)
    return response?.ok ?? false
  }
}
