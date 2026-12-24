import type { Metadata } from 'next'
import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button'
import styles from '@/features/auth/auth.module.css'
import { AuthFrame } from '@/features/auth/components/auth-frame'

export const metadata: Metadata = {
  title: 'Check your inbox',
  robots: { index: false, follow: false },
}

export default function SignUpSuccessPage() {
  return (
    <AuthFrame title="Check your inbox" intro="If this address can receive email, you’ll find a link there that activates your account.">
      <Link className={buttonVariants({ size: 'lg', className: styles.submit })} href="/login">Return to sign in</Link>
      <p className={styles.switch}>No email yet? Check your spam folder, or try again in a few minutes.</p>
    </AuthFrame>
  )
}
