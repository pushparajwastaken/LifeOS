import type { ReactNode } from 'react'
import { Plus } from 'lucide-react'
import styles from '@/components/layout/page.module.css'

/** A create form folded behind one button. Works without JavaScript. `primary` marks the page's main action. */
export function AddPanel({ label, id, summaryId, open, primary = false, children }: { label: string; id?: string; summaryId?: string; open?: boolean; primary?: boolean; children: ReactNode }) {
  return (
    <details className={styles.addPanel} id={id} open={open || undefined} data-primary={primary || undefined}>
      <summary className="press" id={summaryId}><Plus size={18} strokeWidth={2.5} aria-hidden="true" /><span>{label}</span></summary>
      <div className={styles.addPanelBody}>{children}</div>
    </details>
  )
}
