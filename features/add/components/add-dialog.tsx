'use client'

import { Dialog } from '@base-ui/react/dialog'
import { X } from 'lucide-react'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import styles from '@/features/quick-add/components/command-center.module.css'
import type { AddItemKind } from '../add-domain'
import { connectAddDialog, visibleAddButton } from './add-button'
import { AddForm, type AddActions } from './add-form'

/** The Add box in a dialog. The form is new each time it opens. */
export function AddDialog({ actions }: { actions: AddActions }) {
  const [open, setOpen] = useState(false)
  const [start, setStart] = useState<{ typed: string; kind: AddItemKind | null }>({ typed: '', kind: null })
  const saving = useRef(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const returnTo = useRef<HTMLElement | null>(null)

  function changeOpen(next: boolean) {
    // Closing mid-save would hide whether it worked. Saving always ends, by an answer or by the time limit.
    if (!saving.current) setOpen(next)
  }

  const onOpen = useEffectEvent((from: HTMLElement | null, typed: string, kind: AddItemKind | null) => {
    if (open) return
    returnTo.current = from
    setStart({ typed, kind })
    setOpen(true)
  })
  useEffect(() => connectAddDialog((from, typed, kind) => onOpen(from, typed, kind)), [])

  return (
    <Dialog.Root open={open} onOpenChange={changeOpen}>
      <Dialog.Portal>
        <Dialog.Backdrop className={styles.backdrop} />
        <Dialog.Popup className={styles.popup} initialFocus={inputRef} finalFocus={() => (returnTo.current?.isConnected ? returnTo.current : visibleAddButton() ?? true)}>
          <div className={styles.header}>
            <Dialog.Title className={styles.heading}>Add</Dialog.Title>
            <Dialog.Close className={styles.iconButton} aria-label="Close"><X size={18} aria-hidden="true" /></Dialog.Close>
          </div>
          <AddForm actions={actions} inputRef={inputRef} {...start} onSaving={(next) => { saving.current = next }} onOpenAdded={() => changeOpen(false)} />
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
