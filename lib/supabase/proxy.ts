import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { classifyAuth, decideRoute } from './route-decision'

function copyCookies(from: NextResponse, to: NextResponse) {
  from.cookies.getAll().forEach(({ name, value, ...options }) => {
    to.cookies.set(name, value, options)
  })
  return to
}

export async function updateSession(request: NextRequest) {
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
    (error: unknown) => classifyAuth(null, error ?? new Error('No answer')),
  )
  const decision = decideRoute(auth, request.nextUrl.pathname, request.nextUrl.search)
  if (decision.type === 'redirect') return copyCookies(response, NextResponse.redirect(new URL(decision.location, request.nextUrl)))
  if (decision.type === 'unavailable') return copyCookies(response, signInUnavailable())
  return response
}

/** Nobody is let in while the session can't be checked, but nobody is signed out for it either. */
function signInUnavailable() {
  return new NextResponse(
    '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>LifeOS is unavailable</title><body style="font-family:monospace;max-width:32rem;margin:20vh auto;padding:0 1rem"><h1>LifeOS can’t check your sign-in right now</h1><p>You have not been signed out. Wait a moment, then <a href="">try again</a>.</p></body></html>',
    { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Retry-After': '10' } },
  )
}
