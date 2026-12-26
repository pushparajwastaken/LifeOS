'use client'

import Link from 'next/link'
import { useActionState, useState } from 'react'
import { confirmEmailAction, resendEmailCodeAction, type ConfirmEmailState } from '@/app/auth/actions'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import styles from '../auth.module.css'

const initialState: ConfirmEmailState = {}

/** `email` is the address used at sign-up. It is empty when the page is opened in another browser. */
export function ConfirmEmailForm({ email: signUpEmail }: { email: string }) {
  const [confirmState, confirmAction, confirming] = useActionState(confirmEmailAction, initialState)
  const [resendState, resendAction, resending] = useActionState(resendEmailCodeAction, initialState)
  // React clears uncontrolled fields after an action, which would wipe this on a wrong code.
  const [email, setEmail] = useState(signUpEmail)
  // Only the latest result is shown: a new code makes "that code is wrong" out of date, and the other way round.
  const [latest, setLatest] = useState<'confirm' | 'resend'>('confirm')

  return (
    <div className={styles.result}>
      <form action={confirmAction} onSubmit={() => setLatest('confirm')} className={styles.form}>
        <div className={styles.field}>
          <Label htmlFor="confirm-email">Email address</Label>
          <Input id="confirm-email" name="email" type="email" autoComplete="email" inputMode="email" maxLength={254} placeholder="you@example.com" required value={email} onChange={(event) => setEmail(event.target.value)} />
        </div>
        <div className={styles.field}>
          <Label htmlFor="confirm-code">Code</Label>
          <Input id="confirm-code" name="code" type="text" autoComplete="one-time-code" inputMode="numeric" maxLength={16} aria-describedby="confirm-code-hint" required />
          <p id="confirm-code-hint" className={styles.hint}>It works for 5 minutes. Check your spam folder if you can’t find the email.</p>
        </div>
        {latest === 'confirm' && confirmState.error && <p className={styles.error} role="alert">{confirmState.error}</p>}
        <Button className={styles.submit} type="submit" size="lg" disabled={confirming}>
          {confirming ? 'Confirming…' : 'Confirm email'}
        </Button>
      </form>
      <form action={resendAction} onSubmit={() => setLatest('resend')} className={styles.form}>
        <input type="hidden" name="email" value={email} />
        <Button className={styles.submit} type="submit" variant="outline" size="lg" disabled={resending}>
          {resending ? 'Sending a new code…' : 'Send a new code'}
        </Button>
        {latest === 'resend' && resendState.error && <p className={styles.error} role="alert">{resendState.error}</p>}
        <p role="status" aria-live="polite">{latest === 'resend' && resendState.sent && !resending ? 'If this address still needs confirming, a new code is on its way.' : ''}</p>
      </form>
      <Link className={styles.link} href="/login">Return to sign in</Link>
    </div>
  )
}
