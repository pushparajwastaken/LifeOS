import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button'
import { AuthForm } from '@/features/auth/components/auth-form'
import { AuthFrame } from '@/features/auth/components/auth-frame'
import { PasswordRecoveryForm } from '@/features/auth/components/password-recovery-form'
import { PasswordUpdateForm } from '@/features/auth/components/password-update-form'
import styles from '../auth.module.css'

type AuthPageProps = {
  mode: 'login' | 'sign-up' | 'forgot-password' | 'update-password'
  recoveryState?: 'ready' | 'invalid' | 'unavailable' | 'updated'
  /** Sign-in only: where to go afterwards, exactly as it came in the address. */
  next?: string
}

const COPY = {
  login: { title: 'Sign in', intro: 'Your records are private unless you choose to share your focus time.' },
  'sign-up': { title: 'Create your account', intro: 'It takes an email address and a password. Your records are private unless you choose to share your focus time.' },
  'forgot-password': { title: 'Reset your password', intro: 'Enter the email address of your account. If one matches, we’ll send a link to choose a new password.' },
  ready: { title: 'Choose a new password', intro: 'You will sign in with it from now on.' },
  updated: { title: 'Password updated', intro: 'Sign in with your new password to continue.' },
  invalid: { title: 'This link has expired', intro: 'It is invalid or has already been used. Ask for a new one to continue.' },
  unavailable: { title: 'We could not check your link', intro: 'The sign-in service did not answer. Your link may still work, so wait a moment and try again.' },
}

export function AuthPage({ mode, recoveryState = 'ready', next }: AuthPageProps) {
  const copy = COPY[mode === 'update-password' ? recoveryState : mode]

  return (
    <AuthFrame title={copy.title} intro={copy.intro}>
      {mode === 'login' ? <AuthForm mode="login" next={next} /> : null}
      {mode === 'sign-up' ? <AuthForm mode="sign-up" /> : null}
      {mode === 'forgot-password' ? <PasswordRecoveryForm /> : null}
      {mode === 'update-password' && recoveryState === 'ready' ? <PasswordUpdateForm /> : null}
      {mode === 'update-password' && recoveryState === 'updated' ? <Link className={buttonVariants({ size: 'lg', className: styles.submit })} href="/login">Sign in</Link> : null}
      {mode === 'update-password' && recoveryState === 'unavailable' ? (
        <div className={styles.result}>
          {/* A plain link, so the browser asks the server again instead of reusing this page. */}
          <a className={buttonVariants({ size: 'lg', className: styles.submit })} href="/update-password">Try again</a>
          <Link className={styles.link} href="/login">Return to sign in</Link>
        </div>
      ) : null}
      {mode === 'update-password' && recoveryState === 'invalid' ? (
        <div className={styles.result}>
          <Link className={buttonVariants({ size: 'lg', className: styles.submit })} href="/forgot-password">Send a new link</Link>
          <Link className={styles.link} href="/login">Return to sign in</Link>
        </div>
      ) : null}

      {mode !== 'update-password' ? (
        <p className={styles.switch}>
          {mode === 'login' ? 'New to LifeOS?' : mode === 'sign-up' ? 'Already have an account?' : 'Remember your password?'}
          <Link className={styles.link} href={mode === 'login' ? '/sign-up' : '/login'}>{mode === 'login' ? 'Create an account' : 'Sign in'}</Link>
        </p>
      ) : null}
    </AuthFrame>
  )
}
