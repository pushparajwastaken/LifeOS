'use client'

import { Play } from 'lucide-react'
import { startQuickFocusAction } from '../focus-actions'
import { runFocusAction, useFocus } from './focus-store'
import styles from './focus.module.css'

/** Starts the timer from the top bar of any page. The running timer has its own bar, so this goes away meanwhile. */
export function QuickStart() {
  const { state: { timer, busy } } = useFocus()
  if (timer) return null
  return (
    <button type="button" className={styles.control} data-main="" aria-disabled={busy !== null} onClick={() => void runFocusAction('start', startQuickFocusAction)}>
      <Play size={18} fill="currentColor" aria-hidden="true" />
      <span className={styles.controlText}>{busy === 'start' ? 'Starting…' : 'Start timer'}</span>
    </button>
  )
}
