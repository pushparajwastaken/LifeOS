'use client'

import { useEffect, type ReactNode } from 'react'
import { Dialog } from '@base-ui/react/dialog'
import { Minimize2 } from 'lucide-react'
import styles from './focus.module.css'

/**
 * Hides the browser's own bars while `open`. Where that is not possible, as on an iPhone, the view still fills the
 * window. Esc leaves the browser's full screen without telling the page about the key, so `onClose` follows from that.
 */
function useBrowserFullScreen(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open || !document.fullscreenEnabled) return
    const root = document.documentElement
    let wanted = true
    const leave = () => { if (document.fullscreenElement === root) void document.exitFullscreen().catch(() => {}) }
    const changed = () => { if (!document.fullscreenElement) onClose() }
    // The answer can come after the view was closed again.
    root.requestFullscreen().then(() => { if (!wanted) leave() }, () => {})
    document.addEventListener('fullscreenchange', changed)
    return () => {
      wanted = false
      document.removeEventListener('fullscreenchange', changed)
      leave()
    }
  }, [open, onClose])
}

type Props = {
  open: boolean
  /** Has to stay the same between renders: a new one would leave and enter full screen again. */
  onClose: () => void
  /** What the keyboard goes to afterwards. */
  returnTo: () => HTMLElement | null
  children: ReactNode
}

/** The running timer on the whole screen, over every page. */
export function FocusScreen({ open, onClose, returnTo, children }: Props) {
  useBrowserFullScreen(open, onClose)
  return (
    <Dialog.Root open={open} onOpenChange={(next) => { if (!next) onClose() }}>
      <Dialog.Portal>
        <Dialog.Popup className={styles.screen} finalFocus={() => returnTo() ?? true}>
          <Dialog.Title className="sr-only">Focus timer, full screen</Dialog.Title>
          <Dialog.Close className={`${styles.control} ${styles.exit}`}><Minimize2 size={18} aria-hidden="true" /> Exit full screen</Dialog.Close>
          <div className={styles.full}>{children}</div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
