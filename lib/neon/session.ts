import { createAuthServer } from '@neon/auth/server'

// Trial: Neon in place of Supabase, on only when LIFEOS_BACKEND=neon. No Next.js imports, so node:test loads it.

export const neonEnabled = () => process.env.LIFEOS_BACKEND === 'neon'

export function neonSetting(name: 'NEON_AUTH_BASE_URL' | 'NEON_AUTH_COOKIE_SECRET' | 'NEON_DATA_API_URL'): string {
  const value = process.env[name]
  if (!value) throw new Error(`${name} is not set, and LIFEOS_BACKEND is neon.`)
  return value
}

type RequestContext = Awaited<ReturnType<Parameters<typeof createAuthServer>[0]['context']>>
type NeonCookie = { name: string; value: string }

/** Remembers which address to confirm between signing up and entering the code, without putting it in the address bar. */
export const CONFIRM_COOKIE = 'lifeos_confirm_email'
export const CONFIRM_PATH = '/sign-up-success'

const COOKIE_PREFIX = '__Secure-neon-auth'

/** Neon's sign-in API for one request. Next.js decodes cookie values, so they are encoded again to be sent on. */
export function neonAuth(cookies: () => NeonCookie[], setCookie: RequestContext['setCookie'], origin: string) {
  return createAuthServer({
    baseUrl: neonSetting('NEON_AUTH_BASE_URL'),
    cookieSecret: neonSetting('NEON_AUTH_COOKIE_SECRET'),
    context: () => ({
      getCookies: () => cookies()
        .filter(({ name }) => name.startsWith(COOKIE_PREFIX))
        .map(({ name, value }) => `${name}=${encodeURIComponent(value)}`)
        .join('; '),
      setCookie,
      getHeader: () => null,
      getOrigin: () => origin,
      getFramework: () => 'nextjs',
    }),
  })
}

export type NeonAuth = ReturnType<typeof neonAuth>
export type NeonUser = { id: string; email: string; user_metadata: { display_name?: string } }

/**
 * The user a Neon token was issued to. The token comes straight from Neon's sign-in service over HTTPS, and the
 * Data API checks its signature on every query, so it is only read here.
 */
export function userFromToken(token: string): NeonUser | null {
  try {
    const claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8')) as Record<string, unknown>
    if (typeof claims.sub !== 'string' || !claims.sub || claims.role !== 'authenticated') return null
    return {
      id: claims.sub,
      email: typeof claims.email === 'string' ? claims.email : '',
      user_metadata: typeof claims.name === 'string' ? { display_name: claims.name } : {},
    }
  } catch {
    return null
  }
}
