import styles from '@/features/quests/quests.module.css'

/** One quiet line of key numbers, joined with " · ". Empty parts are skipped. */
export function StatLine({ parts, title }: { parts: (string | null | false | undefined)[]; title?: string }) {
  const text = parts.filter((part): part is string => Boolean(part)).join(' · ')
  return text ? <p className={styles.statLine} title={title}>{text}</p> : null
}
