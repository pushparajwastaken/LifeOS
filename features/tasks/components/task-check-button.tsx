'use client'

import { Check, X } from 'lucide-react'
import { useFormStatus } from 'react-dom'
import styles from '../tasks.module.css'

/** The box beside a task. Disabled while its form is submitting, so a double press sends once. */
export function TaskCheckButton({ label, state }: { label: string; state: 'open' | 'done' | 'cancelled' }) {
  const { pending } = useFormStatus()
  return (
    <button
      type="submit"
      className={styles.check}
      data-done={state === 'done' || undefined}
      data-closed={state === 'cancelled' || undefined}
      aria-label={label}
      title={label}
      disabled={pending}
      aria-busy={pending || undefined}
    >
      {state === 'cancelled' ? <X size={17} strokeWidth={3} aria-hidden="true" /> : <Check size={17} strokeWidth={3} aria-hidden="true" />}
    </button>
  )
}
