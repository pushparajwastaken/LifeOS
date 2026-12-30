'use client'

import { Play } from 'lucide-react'
import { useSyncExternalStore } from 'react'
import { startQuickFocusAction } from '../focus-actions'
import { runFocusAction, useFocus } from './focus-store'
import styles from './focus.module.css'

const noSubscription = () => () => {}

/**
 * Starts the timer from the top bar of any page. The running timer has its own bar, so this goes away meanwhile.
 * A form, because React keeps a submit that comes before the page's code has loaded. A click would be lost.
 * `loading`: a loading screen sent by the server is replaced together with its button, and the submit with it. There
 * the button only keeps its place until the code runs. Between pages the code already runs, so it stays in view.
 */
export function QuickStart({ loading }: { loading: boolean }) {
  const { state: { timer, busy } } = useFocus()
  const codeRuns = useSyncExternalStore(noSubscription, () => true, () => false)
  if (timer) return null
  return (
    <form action={() => void runFocusAction('start', startQuickFocusAction)}>
      <button type="submit" className={styles.control} data-main="" aria-disabled={busy !== null} style={loading && !codeRuns ? { visibility: 'hidden' } : undefined}>
        <Play size={18} fill="currentColor" aria-hidden="true" />
        <span className={styles.controlText}>{busy === 'start' ? 'Starting…' : 'Start timer'}</span>
      </button>
    </form>
  )
}
