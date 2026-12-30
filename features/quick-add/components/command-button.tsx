'use client'

import { Search } from 'lucide-react'
import { useEffect, useSyncExternalStore } from 'react'
import { NO_OWNER, ownerSeen, type CommandOwner } from '../command-owner'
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

let owner = NO_OWNER
const ownerListeners = new Set<() => void>()

export function changeOwner(next: (current: CommandOwner) => CommandOwner) {
  const changed = next(owner)
  if (changed === owner) return
  owner = changed
  ownerListeners.forEach((listener) => listener())
}

/** Whose page is on screen, or null while that is not known. */
export const currentUser = () => owner.user

function subscribeToOwner(listener: () => void) {
  ownerListeners.add(listener)
  return () => { ownerListeners.delete(listener) }
}

/** Changes when the dialog must forget what it holds, because someone else may be using this tab. */
export const useOwnerEpoch = () => useSyncExternalStore(subscribeToOwner, () => owner.epoch, () => NO_OWNER.epoch)

function useSeenOwner(userEmail?: string) {
  useEffect(() => {
    if (userEmail) changeOwner((current) => ownerSeen(current, userEmail))
  }, [userEmail])
}

/** Says whose page this is where there is no CommandButton to do it. Shows nothing. */
export function PageOwner({ userEmail }: { userEmail?: string }) {
  useSeenOwner(userEmail)
  return null
}

/**
 * Opens search and quick add. The dialog itself is in the root layout, so it stays open when the page behind it changes.
 * `userEmail` is missing on loading and error screens, which do not know the user; that never clears the dialog.
 */
export function CommandButton({ userEmail, label = 'Search or add' }: { userEmail?: string; label?: string }) {
  const isMac = useIsMac()
  useEffect(() => {
    mountedButtons += 1
    return () => { mountedButtons -= 1 }
  }, [])
  useSeenOwner(userEmail)

  return (
    <button
      type="button" data-command-button="" className={styles.trigger} aria-label={label} aria-haspopup="dialog"
      aria-keyshortcuts={isMac ? 'Meta+K' : 'Control+K'} onClick={(event) => openDialog?.(event.currentTarget)}
    >
      <Search size={18} aria-hidden="true" />
      <span className={styles.triggerText}>{label}</span>
      <kbd className={styles.keys}>{isMac ? '⌘ K' : 'Ctrl K'}</kbd>
    </button>
  )
}
