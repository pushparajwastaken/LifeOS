'use client'

import Link from 'next/link'
import { useEffect } from 'react'
import { Button } from '@/components/ui/button'
import styles from './page.module.css'

type PageErrorProps = {
  /** Used in the console message only, for example "Tasks". */
  page: string
  title?: string
  /** Say what was and was not affected, and what to do next. */
  message: string
  error: Error & { digest?: string }
  retry: () => void
}

/** What a page shows when it fails to load: what happened, whether anything was lost, and two ways on. */
export function PageError({ page, title = 'This page could not be loaded', message, error, retry }: PageErrorProps) {
  useEffect(() => {
    console.error(`[LifeOS] ${page} failed to render:`, error.digest ?? 'unknown error')
  }, [error, page])

  return (
    <section className={styles.errorPage} role="alert">
      <h1>{title}</h1>
      <p className={styles.mutedNote}>{message}</p>
      <div className={styles.errorActions}>
        <Button type="button" onClick={() => retry()}>Try again</Button>
        <Link href="/" className={styles.subtleLink}>Go to Home</Link>
      </div>
    </section>
  )
}
