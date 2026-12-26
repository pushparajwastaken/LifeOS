import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { neonAuth, neonEnabled } from '@/lib/neon/session'
import { classifyAuth, decideRoute, LANDING_PATH, type AuthState } from './route-decision'

function copyCookies(from: NextResponse, to: NextResponse) {
  from.cookies.getAll().forEach(({ name, value, ...options }) => {
    to.cookies.set(name, value, options)
  })
  return to
}

type SessionCheck = { auth: AuthState; response: NextResponse }

const unreachable = (error: unknown) => classifyAuth(null, error ?? new Error('No answer'))

async function checkSupabaseSession(request: NextRequest): Promise<SessionCheck> {
  let response = NextResponse.next({ request })
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions: { secure: process.env.NODE_ENV === 'production' },
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          response = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          )
        },
      },
    },
  )

  const auth = await supabase.auth.getUser().then(
    ({ data, error }) => classifyAuth(data.user, error),
    unreachable,
  )
  return { auth, response }
}

/** Asks Neon on every request instead of using its five-minute session cookie, which outlives a sign-out elsewhere. */
async function checkNeonSession(request: NextRequest): Promise<SessionCheck> {
  const changed: Parameters<NextResponse['cookies']['set']>[] = []
  const neon = neonAuth(
    () => request.cookies.getAll(),
    (name, value, options) => { changed.push([name, value, options]) },
    request.nextUrl.origin,
  )
  const auth = await neon.getSession({ query: { disableCookieCache: 'true' } }).then(
    ({ data, error }) => classifyAuth(data?.user, error),
    unreachable,
  )
  for (const [name, value] of changed) request.cookies.set(name as string, value as string)
  const response = NextResponse.next({ request })
  for (const cookie of changed) response.cookies.set(...cookie)
  return { auth, response }
}

export async function updateSession(request: NextRequest) {
  const { auth, response } = await (neonEnabled() ? checkNeonSession(request) : checkSupabaseSession(request))
  const decision = decideRoute(auth, request.nextUrl.pathname, request.nextUrl.search, request.method)
  if (decision.type === 'landing') return copyCookies(response, landingPage(request))
  if (decision.type === 'redirect') return copyCookies(response, NextResponse.redirect(new URL(decision.location, request.nextUrl)))
  if (decision.type === 'unavailable') return copyCookies(response, signInUnavailable())
  return response
}

/**
 * The landing page, with the address staying '/'. Browsers may not keep a copy: Home has the same address, so the
 * Back button would show the landing page to someone who has signed in since.
 */
function landingPage(request: NextRequest) {
  const response = NextResponse.rewrite(new URL(LANDING_PATH, request.nextUrl), { request })
  response.headers.set('Cache-Control', 'private, no-store')
  return response
}

/** Nobody is let in while the session can't be checked, but nobody is signed out for it either. */
function signInUnavailable() {
  return new NextResponse(
    '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>LifeOS is unavailable</title><body style="font-family:monospace;max-width:32rem;margin:20vh auto;padding:0 1rem"><h1>LifeOS can’t check your sign-in right now</h1><p>You have not been signed out. Wait a moment, then <a href="">try again</a>.</p></body></html>',
    { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Retry-After': '10' } },
  )
}
