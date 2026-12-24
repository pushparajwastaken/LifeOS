import type { Metadata } from 'next'
import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button'
import styles from '@/features/auth/auth.module.css'
import { AuthFrame } from '@/features/auth/components/auth-frame'

export const metadata: Metadata = {
  title: 'Link not accepted',
  robots: { index: false, follow: false },
}

export default function AuthErrorPage() {
  return (
    <AuthFrame title="That link could not be used" intro="It may have expired or already been used. Sign up again to get a fresh confirmation email.">
      <Link className={buttonVariants({ size: 'lg', className: styles.submit })} href="/sign-up">Create an account</Link>
      <p className={styles.switch}>Already confirmed? <Link className={styles.link} href="/login">Sign in</Link></p>
    </AuthFrame>
  )
}
