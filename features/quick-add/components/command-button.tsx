'use client'

import { Search } from 'lucide-react'
import { useEffect, useSyncExternalStore } from 'react'
import styles from './command-center.module.css'

type OpenDialog = (from: HTMLElement) => void

let openDialog: OpenDialog | null = null
let mountedButtons = 0

/** Called by the dialog. Returns the clean-up. */
export function connectCommandDialog(open: OpenDialog): () => void {
  openDialog = open
  return () => {
    if (openDialog === open) openDialog = null
  }
}

/** Only pages with the app shell have a button, so the shortcut does nothing on the sign-in pages. */
export const hasCommandButton = () => mountedButtons > 0

/** The button on screen now. The shell has one for wide screens and one for phones, and CSS hides the other. */
export function visibleCommandButton(): HTMLElement | null {
  return [...document.querySelectorAll<HTMLElement>('[data-command-button]')].find((button) => button.getClientRects().length > 0) ?? null
}

const noSubscription = () => () => {}
const readIsMac = () => /mac|iphone|ipad/i.test(navigator.platform)
export const useIsMac = () => useSyncExternalStore(noSubscription, readIsMac, () => false)

/** Opens search and quick add. The dialog itself is in the root layout, so it stays open when the page behind it changes. */
export function CommandButton() {
  const isMac = useIsMac()
  useEffect(() => {
    mountedButtons += 1
    return () => { mountedButtons -= 1 }
  }, [])

  return (
    <button
      type="button" data-command-button="" className={styles.trigger} aria-label="Search or add" aria-haspopup="dialog"
      aria-keyshortcuts={isMac ? 'Meta+K' : 'Control+K'} onClick={(event) => openDialog?.(event.currentTarget)}
    >
      <Search size={18} aria-hidden="true" />
      <span className={styles.triggerText}>Search or add</span>
      <kbd className={styles.keys}>{isMac ? '⌘ K' : 'Ctrl K'}</kbd>
    </button>
  )
}
