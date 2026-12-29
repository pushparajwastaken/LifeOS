import Link from 'next/link'
import styles from '@/components/layout/page.module.css'
import { resolveNotice } from '@/features/quests/quest-notices'

export function GroupNotice({ notice }: { notice?: string }) {
  const message = resolveNotice(notice)
  if (!message) return null
  return <p className={message.tone === 'error' ? styles.errorNotice : styles.notice} role={message.tone === 'error' ? 'alert' : 'status'}>{message.text}</p>
}

/** Shown in place of a form to someone without a public name. The form that sets it is in Settings. */
export function NeedsName({ then }: { then: string }) {
  return (
    <>
      <p className={styles.mutedNote}>You need a public name first. It is what other members see instead of your email address.</p>
      <p className={styles.mutedNote}>{then}</p>
      <div className={styles.confirmRow}><Link href="/settings#sharing" className={styles.primaryLink}>Choose a public name</Link></div>
    </>
  )
}
