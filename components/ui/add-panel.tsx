import type { ReactNode } from 'react'
import styles from '@/features/quests/quests.module.css'

/** A create form folded behind one quiet "+ label" line. Works without JavaScript. */
export function AddPanel({ label, id, summaryId, open, children }: { label: string; id?: string; summaryId?: string; open?: boolean; children: ReactNode }) {
  return (
    <details className={styles.addPanel} id={id} open={open || undefined}>
      <summary id={summaryId}><span aria-hidden="true">+ </span>{label}</summary>
      {children}
    </details>
  )
}
