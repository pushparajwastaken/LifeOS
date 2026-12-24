import styles from '@/components/layout/page.module.css'
import { Figures } from '@/components/ui/figures'

/** One line of key numbers, joined with " · ". Empty parts are skipped. */
export function StatLine({ parts, title }: { parts: (string | null | false | undefined)[]; title?: string }) {
  const text = parts.filter((part): part is string => Boolean(part)).join(' · ')
  return text ? <p className={styles.statLine} title={title}><Figures>{text}</Figures></p> : null
}
