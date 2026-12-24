import { Skeleton } from '@/components/ui/skeleton'
import styles from './page.module.css'

/** Placeholder with the same outline as a page: title, one line, then a list. `label` is read by screen readers. */
export function PageLoading({ label, rows = 4 }: { label: string; rows?: number }) {
  return (
    <section className={styles.loadingPage} role="status">
      <span className="sr-only">{label}</span>
      <div className={styles.loadingHeader} aria-hidden="true">
        <Skeleton className="h-12 w-64 max-w-full" />
        <Skeleton className="h-5 w-44 max-w-full" />
      </div>
      <div className={styles.loadingPanel} aria-hidden="true">
        {Array.from({ length: rows }, (_, index) => <Skeleton key={index} className="h-10 w-full" />)}
      </div>
    </section>
  )
}
