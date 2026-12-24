'use client'

import Link from 'next/link'
import { useActionState, useState } from 'react'
import { requestPasswordResetAction, type RecoveryFormState } from '@/app/auth/actions'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import styles from '../auth.module.css'

const initialState: RecoveryFormState = {}

export function PasswordRecoveryForm() {
  const [state, formAction, pending] = useActionState(requestPasswordResetAction, initialState)
  // React clears uncontrolled fields after an action, which would wipe this on a failed attempt.
  const [email, setEmail] = useState('')

  if (state.sent) {
    return (
      <div className={styles.result} role="status" aria-live="polite">
        <p>If an account matches that email address, you&apos;ll receive a password recovery link shortly. Check your inbox and spam folder.</p>
        <Link className={buttonVariants({ size: 'lg', className: styles.submit })} href="/login">Return to sign in</Link>
      </div>
    )
  }

  return (
    <form action={formAction} className={styles.form}>
      <div className={styles.field}>
        <Label htmlFor="recovery-email">Email address</Label>
        <Input id="recovery-email" name="email" type="email" autoComplete="email" inputMode="email" maxLength={254} placeholder="you@example.com" required value={email} onChange={(event) => setEmail(event.target.value)} />
      </div>
      {state.error && <p className={styles.error} role="alert">{state.error}</p>}
      <Button className={styles.submit} type="submit" size="lg" disabled={pending}>
        {pending ? 'Sending link…' : 'Send recovery link'}
      </Button>
    </form>
  )
}
