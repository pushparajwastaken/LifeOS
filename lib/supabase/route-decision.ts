// Who may open which path, decided without any I/O. Pure TypeScript (node:test loads it).

const PUBLIC_PATHS = new Set(['/login', '/sign-up', '/sign-up-success', '/forgot-password', '/update-password', '/privacy', '/delete-account'])
const isPublicPath = (pathname: string) => PUBLIC_PATHS.has(pathname) || pathname.startsWith('/auth/')

/** The landing page's own route. Signed-out visitors see it at '/', which is its only public address. */
export const LANDING_PATH = '/welcome'

/** These answer with a file or handle a one-time return, so after signing in the user lands on Settings instead. */
const NOT_A_PAGE: Record<string, string> = { '/settings/export': '/settings', '/settings/calendar/return': '/settings' }

export type AuthState = 'signed-in' | 'signed-out' | 'unavailable'

/**
 * Reads the outcome of `auth.getUser()` (or what it threw). Only an answer from the sign-in service means signed
 * out; no answer, a server error or a rate limit means it could not be checked.
 */
export function classifyAuth(user: unknown, error: unknown): AuthState {
  if (user) return 'signed-in'
  if (!error) return 'signed-out'
  const { name, status } = error as { name?: string; status?: number }
  if (name === 'AuthSessionMissingError') return 'signed-out'
  if (name === 'AuthRetryableFetchError' || !status || status === 429 || status >= 500) return 'unavailable'
  return 'signed-out'
}

/** `value` when it is a path to a LifeOS page, otherwise '/'. Never another site and never a sign-in page. */
export function safeNextPath(value: unknown): string {
  // Browsers drop control characters and read a backslash as a slash, so both could hide another host.
  if (typeof value !== 'string' || value.length > 512 || !/^\/(?!\/)[^\\\u0000-\u001f\u007f]*$/.test(value)) return '/'
  const base = 'http://lifeos.invalid'
  const url = URL.canParse(value, base) ? new URL(value, base) : null
  if (!url || url.origin !== base || url.pathname.startsWith('//') || isPublicPath(url.pathname) || url.pathname === LANDING_PATH) return '/'
  return `${url.pathname}${url.search}${url.hash}`
}

function loginPath(pathname: string, search: string): string {
  const params = new URLSearchParams(NOT_A_PAGE[pathname] ? '' : search)
  params.delete('_rsc')
  params.delete('notice')
  const next = safeNextPath(`${NOT_A_PAGE[pathname] ?? pathname}${params.size ? `?${params}` : ''}`)
  return next === '/' ? '/login' : `/login?${new URLSearchParams({ next })}`
}

export type RouteDecision = { type: 'pass' } | { type: 'landing' } | { type: 'redirect'; location: string } | { type: 'unavailable' }

export function decideRoute(auth: AuthState, pathname: string, search: string, method = 'GET'): RouteDecision {
  if (pathname === LANDING_PATH) return { type: 'redirect', location: '/' }
  // Only page views: a form sent from Home after the session ended still goes to the login page.
  if (auth === 'signed-out' && pathname === '/' && (method === 'GET' || method === 'HEAD')) return { type: 'landing' }
  if (auth === 'signed-in') {
    if (pathname !== '/login' && pathname !== '/sign-up') return { type: 'pass' }
    return { type: 'redirect', location: safeNextPath(new URLSearchParams(search).get('next')) }
  }
  if (isPublicPath(pathname)) return { type: 'pass' }
  return auth === 'unavailable' ? { type: 'unavailable' } : { type: 'redirect', location: loginPath(pathname, search) }
}
