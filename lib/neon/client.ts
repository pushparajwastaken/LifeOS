import 'server-only'

import { PostgrestClient } from '@supabase/postgrest-js'
import type { SupabaseClient } from '@supabase/supabase-js'
import { cookies, headers } from 'next/headers'
import { cache } from 'react'
import { neonAuth, neonSetting, userFromToken, type NeonAuth } from './session'

type AuthError = { message: string; code?: string; status?: number }
type TokenResult = { token: string | null; error: AuthError | null }

const NOT_IN_TRIAL = { data: { user: null }, error: { message: 'Not part of the Neon trial.', code: 'not_in_trial', status: 400 } }

async function requestAuth(): Promise<NeonAuth> {
  const [cookieStore, headerStore] = await Promise.all([cookies(), headers()])
  return neonAuth(
    () => cookieStore.getAll(),
    (name, value, options) => {
      try {
        cookieStore.set(name, value, options)
      } catch {
        // Server Components cannot set cookies; the proxy refreshes sessions.
      }
    },
    headerStore.get('origin') ?? '',
  )
}

/** Neon checks the session each time this is called, so a session ended elsewhere stops working at once. */
async function fetchToken(): Promise<TokenResult> {
  // @neon/auth 0.9.0 types this method as unknown.
  const auth = (await requestAuth()) as unknown as { token(): Promise<{ data: { token?: string } | null; error: AuthError | null }> }
  const { data, error } = await auth.token()
  return { token: data?.token ?? null, error }
}

type EmailCodes = {
  verifyEmail(body: { email: string; otp: string }): Promise<{ error: Partial<AuthError> | null }>
  sendVerificationOtp(body: { email: string; type: 'email-verification' }): Promise<{ error: Partial<AuthError> | null }>
}

/** Neon's endpoints for the codes that confirm an email address. @neon/auth 0.9.0 types them as unknown too. */
async function emailCodes(): Promise<EmailCodes> {
  return ((await requestAuth()) as unknown as { emailOtp: EmailCodes }).emailOtp
}

/** Sets a new password with the one-time token from a reset email. No session is needed, and none is created. */
export async function resetNeonPassword(token: string, newPassword: string): Promise<Partial<AuthError> | null> {
  const { error } = await (await requestAuth()).resetPassword({ newPassword, token })
  return error
}

/** One check per page render, however many clients the page and its layout create. Actions are not cached here. */
const renderToken = cache(fetchToken)

/**
 * The parts of the Supabase client that LifeOS uses, answered by Neon: `from` and `rpc` go to Neon's Data API as the
 * signed-in user, `auth` to its sign-in service.
 */
export function createNeonClient(): SupabaseClient {
  let pending: Promise<TokenResult> | null = null
  const currentToken = () => (pending ??= renderToken())

  const database = new PostgrestClient(neonSetting('NEON_DATA_API_URL'), {
    fetch: async (input, init) => {
      const { token, error } = await currentToken()
      if (!token) return Response.json({ code: 'no_session', message: error?.message ?? 'Not signed in.' }, { status: 401 })
      const requestHeaders = new Headers(init?.headers)
      requestHeaders.set('Authorization', `Bearer ${token}`)
      return fetch(input, { ...init, headers: requestHeaders })
    },
  })

  /** Neon has no sign-up trigger on LifeOS tables, so the profile row is created with the first session. */
  async function ensureProfile() {
    pending = fetchToken()
    const { token } = await pending
    const user = token ? userFromToken(token) : null
    if (!user) return null
    const { error } = await database.from('profiles')
      .upsert({ id: user.id, display_name: user.user_metadata.display_name || 'Your space' }, { onConflict: 'id', ignoreDuplicates: true })
    if (error) console.error('Neon trial: the profile could not be created.', error.code)
    return user
  }

  const auth = {
    async getUser() {
      const { token, error } = await currentToken()
      return { data: { user: token ? userFromToken(token) : null }, error }
    },
    async signInWithPassword({ email, password }: { email: string; password: string }) {
      const { error } = await (await requestAuth()).signIn.email({ email, password })
      if (!error) await ensureProfile()
      return { error }
    },
    async signUp({ email, password, options }: { email: string; password: string; options?: { data?: { display_name?: string } } }) {
      const { error } = await (await requestAuth()).signUp.email({ email, password, name: options?.data?.display_name ?? 'Your space' })
      if (error) return { data: { session: null }, error }
      // No session yet means Neon wants the email address confirmed first.
      const user = await ensureProfile()
      return { data: { session: user ? { user } : null }, error: null }
    },
    /** Confirms an email address with the code sent to it. Neon may sign the user in at the same time. */
    async verifyOtp({ email, token }: { email: string; token: string }) {
      const { error } = await (await emailCodes()).verifyEmail({ email, otp: token })
      if (error) return { data: { session: null }, error }
      const user = await ensureProfile()
      return { data: { session: user ? { user } : null }, error: null }
    },
    async resend({ email }: { email: string }) {
      const { error } = await (await emailCodes()).sendVerificationOtp({ email, type: 'email-verification' })
      return { error }
    },
    async signOut() {
      const { error } = await (await requestAuth()).signOut()
      pending = null
      return { error }
    },
    async resetPasswordForEmail(email: string, { redirectTo }: { redirectTo: string }) {
      const { error } = await (await requestAuth()).requestPasswordReset({ email, redirectTo })
      return { error }
    },
    // A reset ends in resetNeonPassword instead of these two.
    updateUser: async () => NOT_IN_TRIAL,
    exchangeCodeForSession: async () => NOT_IN_TRIAL,
  }

  return {
    from: database.from.bind(database),
    rpc: database.rpc.bind(database),
    auth,
  } as unknown as SupabaseClient
}
