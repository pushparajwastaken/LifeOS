import type { Metadata } from 'next'
import { AuthPage } from '@/features/auth/components/auth-page'

export const metadata: Metadata = {
  title: 'Sign in',
  description: 'Sign in to your private LifeOS workspace.',
  robots: { index: false, follow: false },
}

type LoginPageProps = { searchParams: Promise<{ next?: string | string[] }> }

/** `next` is where to go after signing in. It is passed on as is; the sign-in action decides whether it is safe. */
export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { next } = await searchParams
  return <AuthPage mode="login" next={Array.isArray(next) ? next[0] : next} />
}
