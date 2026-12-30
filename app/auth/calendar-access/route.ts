import { PostgrestClient } from '@supabase/postgrest-js'
import type { SupabaseClient } from '@supabase/supabase-js'
import { disconnectGoogleCalendar } from '@/features/calendar/calendar-service'
import { neonEnabled, neonSetting } from '@/lib/neon/session'

const answer = (status: number) => new Response(null, { status, headers: { 'Cache-Control': 'no-store' } })

/**
 * Gives back Google's permission for the calendar, for the Android app just before it deletes an account. Only the
 * website can do that. The app has no cookies here: it sends its database token, and the database checks it.
 */
export async function DELETE(request: Request) {
  const authorization = request.headers.get('authorization') ?? ''
  if (!neonEnabled()) return answer(404)
  if (!/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(authorization)) return answer(401)

  const database = new PostgrestClient(neonSetting('NEON_DATA_API_URL'), { headers: { Authorization: authorization } })
  // Row-level security only returns the caller's own row, so its user_id is the checked owner of the token.
  const { data, error, status } = await database.from('habit_calendar_connections').select('user_id').maybeSingle()
  if (error) return answer(status === 401 || status === 403 ? 401 : 503)
  if (!data) return answer(204)
  try {
    await disconnectGoogleCalendar(database as unknown as SupabaseClient, data.user_id)
    return answer(204)
  } catch {
    // Already logged where it happened.
    return answer(502)
  }
}
