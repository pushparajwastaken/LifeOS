import { PostgrestClient } from '@supabase/postgrest-js'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { AppUser, NeonAuth } from '../auth/neon-auth'
import { phoneTimeZone } from './settings'

/** The parts of the website's client that its services and actions use, answered by Neon for the signed-in user. */
export function createDataClient(auth: NeonAuth, dataUrl: string, send: typeof fetch): SupabaseClient {
  const database = new PostgrestClient(dataUrl, {
    fetch: async (input, init) => {
      const { token, error } = await auth.getToken()
      if (!token) return Response.json({ code: error?.code, message: error?.message }, { status: error?.code === 'no_session' ? 401 : 503 })
      const headers = new Headers(init?.headers)
      headers.set('Authorization', `Bearer ${token}`)
      return send(input, { ...init, headers, credentials: 'omit' })
    },
  })
  return {
    from: database.from.bind(database),
    rpc: database.rpc.bind(database),
    auth: {
      getUser: async () => {
        const { user, error } = await auth.getUser()
        return { data: { user }, error }
      },
    },
  } as unknown as SupabaseClient
}

/**
 * Neon has no sign-up trigger on LifeOS tables, so the profile row is created with the first session. A new account
 * starts in the phone's timezone; an existing profile is never changed.
 */
export async function ensureProfile(client: SupabaseClient, user: AppUser, timeZone = phoneTimeZone()): Promise<boolean> {
  const { error } = await client.from('profiles')
    .upsert({ id: user.id, display_name: user.user_metadata.display_name || 'Your space', ...(timeZone ? { timezone: timeZone } : {}) }, { onConflict: 'id', ignoreDuplicates: true })
  return !error
}
