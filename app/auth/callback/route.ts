import { NextRequest, NextResponse } from 'next/server'
import { neonEnabled } from '@/lib/neon/session'
import { RECOVERY_COOKIE, RECOVERY_COOKIE_PATH } from '@/lib/supabase/recovery'
import { createClient } from '@/lib/supabase/server'

export async function GET(request: NextRequest) {
  const isRecovery = request.nextUrl.searchParams.get('flow') === 'recovery'
    && request.nextUrl.searchParams.get('next') === '/update-password'
  const refused = () => NextResponse.redirect(new URL(isRecovery ? '/update-password?error=invalid-link' : '/auth/error', request.url))

  let recovery = 'verified'
  if (neonEnabled()) {
    // Neon's link carries a one-time token that sets the password, so the cookie holds it for the form.
    const token = request.nextUrl.searchParams.get('token')
    if (!isRecovery || !token) return refused()
    recovery = token
  } else {
    const code = request.nextUrl.searchParams.get('code')
    if (!code) return refused()
    const supabase = await createClient()
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (error) return refused()
  }

  const response = NextResponse.redirect(new URL(isRecovery ? '/update-password' : '/', request.url))
  if (isRecovery) {
    response.cookies.set(RECOVERY_COOKIE, recovery, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: RECOVERY_COOKIE_PATH,
      maxAge: 15 * 60,
    })
  }
  return response
}
