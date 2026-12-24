import type { Metadata } from 'next'
import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button'
import styles from '@/components/layout/page.module.css'

export const metadata: Metadata = { title: 'Page not found' }

/** Shown for unknown addresses and for records that no longer exist. No shell: the visitor may be signed out. */
export default function NotFound() {
  return (
    <main className={styles.errorPage}>
      <h1>This page does not exist</h1>
      <p className={styles.mutedNote}>The address may be mistyped, or the record may have been deleted.</p>
      <div className={styles.errorActions}>
        <Link href="/" className={buttonVariants()}>Go to Home</Link>
        <Link href="/tasks" className={styles.subtleLink}>Open Tasks</Link>
      </div>
    </main>
  )
}
