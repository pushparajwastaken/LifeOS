import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { AuthPage } from '@/features/auth/components/auth-page'
import { neonEnabled } from '@/lib/neon/session'
import { RECOVERY_COOKIE } from '@/lib/supabase/recovery'
import { createClient } from '@/lib/supabase/server'

export const metadata: Metadata = {
  title: 'Update password',
  description: 'Choose a new password for your LifeOS account.',
  robots: { index: false, follow: false },
}

type UpdatePasswordPageProps = {
  searchParams: Promise<{ updated?: string; error?: string }>
}

/** True when the sign-in service answered and refused the session. No answer, a server error or a rate limit says nothing about the link. */
const isRefusal = (status: number | undefined) => status !== undefined && status >= 400 && status < 500 && status !== 429

export default async function UpdatePasswordPage({ searchParams }: UpdatePasswordPageProps) {
  const params = await searchParams
  if (params.updated === '1') return <AuthPage mode="update-password" recoveryState="updated" />
  if (params.error === 'invalid-link') return <AuthPage mode="update-password" recoveryState="invalid" />

  const cookieStore = await cookies()
  const recovery = cookieStore.get(RECOVERY_COOKIE)?.value
  // Neon checked the token when the link was opened, and checks it again when the form is sent.
  if (neonEnabled()) return <AuthPage mode="update-password" recoveryState={recovery ? 'ready' : 'invalid'} />
  if (recovery !== 'verified') return <AuthPage mode="update-password" recoveryState="invalid" />

  const supabase = await createClient()
  const { data: { user }, error } = await supabase.auth.getUser()
  if (error && !isRefusal(error.status)) return <AuthPage mode="update-password" recoveryState="unavailable" />
  if (error || !user) return <AuthPage mode="update-password" recoveryState="invalid" />

  return <AuthPage mode="update-password" recoveryState="ready" />
}
