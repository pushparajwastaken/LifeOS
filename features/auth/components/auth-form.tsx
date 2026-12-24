'use client'

import Link from 'next/link'
import { useActionState, useState } from 'react'
import { signInAction, signUpAction, type AuthFormState } from '@/app/auth/actions'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import styles from '../auth.module.css'

type AuthFormProps = {
  mode: 'login' | 'sign-up'
  /** Sent to the sign-in action unchecked; the action decides whether it is safe to follow. */
  next?: string
}

const initialState: AuthFormState = {}

export function AuthForm({ mode, next }: AuthFormProps) {
  const isSignUp = mode === 'sign-up'
  const action = isSignUp ? signUpAction : signInAction
  const [state, formAction, pending] = useActionState(action, initialState)
  // React clears uncontrolled fields after an action, which would wipe these on a failed attempt.
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')

  return (
    <form action={formAction} className={styles.form}>
      {!isSignUp && next ? <input type="hidden" name="next" value={next} /> : null}
      {isSignUp && (
        <div className={styles.field}>
          <Label htmlFor="displayName">Name <span className={styles.optional}>(optional)</span></Label>
          <Input id="displayName" name="displayName" type="text" autoComplete="name" maxLength={120} value={displayName} onChange={(event) => setDisplayName(event.target.value)} />
        </div>
      )}
      <div className={styles.field}>
        <Label htmlFor="email">Email address</Label>
        <Input id="email" name="email" type="email" autoComplete="email" inputMode="email" maxLength={254} placeholder="you@example.com" required value={email} onChange={(event) => setEmail(event.target.value)} />
      </div>
      <div className={styles.field}>
        <Label htmlFor="password">Password</Label>
        <Input id="password" name="password" type="password" autoComplete={isSignUp ? 'new-password' : 'current-password'} minLength={isSignUp ? 8 : undefined} aria-describedby={isSignUp ? 'password-hint' : undefined} required />
        {isSignUp ? <p id="password-hint" className={styles.hint}>At least 8 characters.</p> : null}
      </div>
      {!isSignUp && <Link className={styles.link} href="/forgot-password">Forgot password?</Link>}

      {state.error && <p className={styles.error} role="alert">{state.error}</p>}

      <Button className={styles.submit} type="submit" size="lg" disabled={pending}>
        {pending ? (isSignUp ? 'Creating your account…' : 'Signing in…') : (isSignUp ? 'Create account' : 'Sign in')}
      </Button>
      {isSignUp && <p className={styles.hint}>You may need to confirm your email address before you can sign in.</p>}
    </form>
  )
}
