'use client'

import { Plus } from 'lucide-react'
import type { AddItemKind } from '../add-domain'

type OpenAdd = (from: HTMLElement | null, text: string, kind: AddItemKind | null) => void

let openAdd: OpenAdd | null = null

/** Called by the Add box, which is in the root layout. Returns the clean-up. */
export function connectAddDialog(open: OpenAdd): () => void {
  openAdd = open
  return () => {
    if (openAdd === open) openAdd = null
  }
}

/** Opens the Add box with `text` in it, and `kind` chosen. Closing it puts the focus back on `from`. */
export const openAddDialog = (from: HTMLElement | null, text = '', kind: AddItemKind | null = null) => openAdd?.(from, text, kind)

/** The Add button on screen now. The shell has one for wide screens and one for phones, and CSS hides the other. */
export function visibleAddButton(): HTMLElement | null {
  return [...document.querySelectorAll<HTMLElement>('[data-add-button]')].find((button) => button.getClientRects().length > 0) ?? null
}

export function AddButton({ className, iconSize, label = 'Add', kind = null }: { className: string; iconSize: number; label?: string; kind?: AddItemKind | null }) {
  return (
    <button type="button" data-add-button="" className={className} aria-haspopup="dialog" onClick={(event) => openAddDialog(event.currentTarget, '', kind)}>
      <Plus size={iconSize} strokeWidth={2.5} aria-hidden="true" />
      <span>{label}</span>
    </button>
  )
}
