import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button'
import styles from '@/features/auth/auth.module.css'
import { AuthFrame } from '@/features/auth/components/auth-frame'
import { ConfirmEmailForm } from '@/features/auth/components/confirm-email-form'
import { CONFIRM_COOKIE, neonEnabled } from '@/lib/neon/session'

export const metadata: Metadata = {
  title: 'Check your inbox',
  robots: { index: false, follow: false },
}

type SignUpSuccessPageProps = {
  searchParams: Promise<{ confirmed?: string }>
}

export default async function SignUpSuccessPage({ searchParams }: SignUpSuccessPageProps) {
  if (neonEnabled()) {
    if ((await searchParams).confirmed === '1') {
      return (
        <AuthFrame title="Email confirmed" intro="Your account is ready. Sign in to start.">
          <Link className={buttonVariants({ size: 'lg', className: styles.submit })} href="/login">Sign in</Link>
        </AuthFrame>
      )
    }
    const email = (await cookies()).get(CONFIRM_COOKIE)?.value ?? ''
    return (
      <AuthFrame title="Confirm your email" intro="Enter the code from the email we sent you.">
        <ConfirmEmailForm email={email} />
      </AuthFrame>
    )
  }

  return (
    <AuthFrame title="Check your inbox" intro="If this address can receive email, you’ll find a link there that activates your account.">
      <Link className={buttonVariants({ size: 'lg', className: styles.submit })} href="/login">Return to sign in</Link>
      <p className={styles.switch}>No email yet? Check your spam folder, or try again in a few minutes.</p>
    </AuthFrame>
  )
}
