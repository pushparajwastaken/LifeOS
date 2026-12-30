// Signing in to Neon from the phone. No React Native imports, so node:test loads it.
// The session cookie is the long-lived credential. It is exchanged for database tokens that last 15 minutes.

export type AuthError = { message: string; code: string; status?: number }
export type AppUser = { id: string; email: string; user_metadata: { display_name?: string } }
export type SessionStore = { read(): Promise<string | null>; write(value: string): Promise<void>; clear(): Promise<void> }

type Options = {
  baseUrl: string
  /** Neon only answers requests that name a trusted site. */
  origin: string
  store: SessionStore
  fetch: typeof fetch
  now?: () => number
}
type Token = { value: string; user: AppUser; expiresAt: number }
type TokenResult = { token: string | null; error: AuthError | null }

const SESSION_COOKIE = /(?:^|[,;]\s*)(__Secure-neon-auth\.session_token=[^;,\s]+)/
const RENEW_BEFORE_MS = 60_000

const unavailable = (status?: number): AuthError => ({ code: 'unavailable', message: 'The sign-in service could not be reached.', status })
const noSession = (): AuthError => ({ code: 'no_session', message: 'You are not signed in.', status: 401 })
const isTemporary = (status: number) => status === 408 || status === 429 || status >= 500

function readToken(value: string): Token | null {
  try {
    const bytes = Uint8Array.from(atob(value.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')), (character) => character.charCodeAt(0))
    const claims = JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>
    if (typeof claims.sub !== 'string' || !claims.sub || claims.role !== 'authenticated' || typeof claims.exp !== 'number') return null
    return {
      value,
      expiresAt: claims.exp * 1000,
      user: {
        id: claims.sub,
        email: typeof claims.email === 'string' ? claims.email : '',
        user_metadata: typeof claims.name === 'string' ? { display_name: claims.name } : {},
      },
    }
  } catch {
    return null
  }
}

export function createNeonAuth({ baseUrl, origin, store, fetch: send, now = Date.now }: Options) {
  let token: Token | null = null
  let pending: Promise<TokenResult> | null = null
  // Goes up whenever the session changes, so an answer to an older request is dropped.
  let session = 0
  const listeners = new Set<() => void>()

  const request = (path: string, { body, cookie }: { body?: unknown; cookie?: string | null } = {}) => send(`${baseUrl}${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    // The cookie is handled here, never by the phone's shared cookie storage.
    credentials: 'omit',
    headers: {
      Origin: origin,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(cookie ? { Cookie: cookie } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })

  const sessionCookie = (response: Response) => SESSION_COOKIE.exec(response.headers.get('set-cookie') ?? '')?.[1] ?? null

  async function post(path: string, body: unknown): Promise<{ response: Response; error: null } | { response: null; error: AuthError }> {
    let response: Response
    try {
      response = await request(path, { body })
    } catch {
      return { response: null, error: unavailable() }
    }
    if (response.ok) return { response, error: null }
    if (isTemporary(response.status) && response.status !== 429) return { response: null, error: unavailable(response.status) }
    const answer = (await response.json().catch(() => ({}))) as { code?: unknown; message?: unknown }
    const text = (value: unknown, otherwise: string) => (typeof value === 'string' ? value : otherwise)
    return { response: null, error: { code: text(answer.code, 'refused'), message: text(answer.message, 'The sign-in service refused the request.'), status: response.status } }
  }
  const ask = async (path: string, body: unknown): Promise<{ error: AuthError | null }> => ({ error: (await post(path, body)).error })

  async function forget() {
    session += 1
    token = null
    pending = null
    await store.clear()
  }

  async function fetchToken(): Promise<TokenResult> {
    const started = session
    const cookie = await store.read()
    if (!cookie) return { token: null, error: noSession() }
    let response: Response
    let value: unknown
    try {
      response = await request('/token', { cookie })
      value = response.ok ? ((await response.json()) as { token?: unknown }).token : null
    } catch {
      return { token: null, error: unavailable() }
    }
    if (started !== session) return { token: null, error: noSession() }
    if (isTemporary(response.status)) return { token: null, error: unavailable(response.status) }
    if (response.status === 401) {
      await forget()
      for (const listener of listeners) listener()
      return { token: null, error: noSession() }
    }
    const next = typeof value === 'string' ? readToken(value) : null
    if (!next) return { token: null, error: { code: 'bad_token', message: 'The sign-in service gave an unexpected answer.', status: response.status } }
    const renewed = sessionCookie(response)
    if (renewed && renewed !== cookie) await store.write(renewed)
    token = next
    return { token: next.value, error: null }
  }

  async function getToken(): Promise<TokenResult> {
    if (token && token.expiresAt - RENEW_BEFORE_MS > now()) return { token: token.value, error: null }
    if (!pending) {
      const current: Promise<TokenResult> = fetchToken().finally(() => { if (pending === current) pending = null })
      pending = current
    }
    return pending
  }

  return {
    getToken,

    async getUser(): Promise<{ user: AppUser | null; error: AuthError | null }> {
      const { error } = await getToken()
      return error ? { user: null, error } : { user: token?.user ?? null, error: null }
    },

    /** These four start no session on the phone. Signing in is always its own step. */
    signUp: (email: string, password: string, name: string) => ask('/sign-up/email', { email, password, name }),
    confirmEmail: (email: string, code: string) => ask('/email-otp/verify-email', { email, otp: code }),
    sendCode: (email: string) => ask('/email-otp/send-verification-otp', { email, type: 'email-verification' }),
    /** The link in the email opens the website, where the new password is chosen. */
    sendResetLink: (email: string) => ask('/request-password-reset', { email, redirectTo: `${origin}/auth/callback?flow=recovery&next=%2Fupdate-password` }),

    async signIn(email: string, password: string): Promise<{ error: AuthError | null }> {
      const { response, error } = await post('/sign-in/email', { email, password })
      if (!response) return { error }
      const cookie = sessionCookie(response)
      if (!cookie) return { error: { code: 'no_session_cookie', message: 'The sign-in service gave an unexpected answer.' } }
      await forget()
      await store.write(cookie)
      return { error: null }
    },

    /** Always signs out on the phone. The server is told when it can be reached. */
    async signOut(): Promise<void> {
      const cookie = await store.read()
      await forget()
      if (cookie) await request('/sign-out', { body: {}, cookie }).catch(() => undefined)
    },

    /** Called when the server says the session is over, for example after a password reset elsewhere. */
    onSessionEnded(listener: () => void): () => void {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
  }
}

export type NeonAuth = ReturnType<typeof createNeonAuth>
