'use client'

import Link from 'next/link'
import { useState, useActionState } from 'react'
import { updatePasswordAction, type PasswordUpdateState } from '@/app/auth/actions'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import styles from '../auth.module.css'

const initialState: PasswordUpdateState = {}

export function PasswordUpdateForm() {
  const [state, formAction, pending] = useActionState(updatePasswordAction, initialState)
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmation, setShowConfirmation] = useState(false)

  return (
    <form action={formAction} className={styles.form}>
      <div className={styles.field}>
        <Label htmlFor="new-password">New password</Label>
        <span className={styles.password}>
          <Input id="new-password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" minLength={8} maxLength={256} aria-describedby="new-password-hint" required />
          <Button type="button" variant="outline" aria-label={showPassword ? 'Hide new password' : 'Show new password'} aria-pressed={showPassword} onClick={() => setShowPassword(value => !value)}>{showPassword ? 'Hide' : 'Show'}</Button>
        </span>
        <p id="new-password-hint" className={styles.hint}>At least 8 characters.</p>
      </div>
      <div className={styles.field}>
        <Label htmlFor="confirm-password">Confirm new password</Label>
        <span className={styles.password}>
          <Input id="confirm-password" name="confirmPassword" type={showConfirmation ? 'text' : 'password'} autoComplete="new-password" minLength={8} maxLength={256} required />
          <Button type="button" variant="outline" aria-label={showConfirmation ? 'Hide password confirmation' : 'Show password confirmation'} aria-pressed={showConfirmation} onClick={() => setShowConfirmation(value => !value)}>{showConfirmation ? 'Hide' : 'Show'}</Button>
        </span>
      </div>
      {state.error && <p className={styles.error} role="alert">{state.error}</p>}
      <Button className={styles.submit} type="submit" size="lg" disabled={pending}>
        {pending ? 'Updating password…' : 'Update password'}
      </Button>
      <Link className={styles.link} href="/login">Cancel and return to sign in</Link>
    </form>
  )
}
