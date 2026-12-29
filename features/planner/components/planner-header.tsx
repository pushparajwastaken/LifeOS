import Link from 'next/link'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import styles from '@/components/layout/page.module.css'
import { addDays, plannerHref } from '../planner-domain'
import { timelineHref, type PlannerView } from '../timeline-domain'

export function dayLabel(date: string, options: Intl.DateTimeFormatOptions = { weekday: 'long', month: 'long', day: 'numeric' }) {
  return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', ...options }).format(new Date(`${date}T00:00:00Z`))
}

/** The day, its summary, the links to other days, and the List / Timeline switch. Every link keeps the current view. */
export function PlannerHeader({ date, today, view, children }: { date: string; today: string; view: PlannerView; children: React.ReactNode }) {
  const href = (day: string) => (view === 'timeline' ? timelineHref(day, today) : plannerHref(day, today))
  return (
    <>
      <header className={styles.hero}>
        <div>
          <h1>{dayLabel(date)}</h1>
          <p className={styles.statLine}>{children}</p>
        </div>
        <nav className={styles.inlineForm} aria-label="Change day">
          <Link href={href(addDays(date, -1))} className={styles.subtleLink} aria-label="Previous day"><ChevronLeft size={16} aria-hidden="true" /> {dayLabel(addDays(date, -1), { weekday: 'short' })}</Link>
          {date !== today ? <Link href={href(today)} className={styles.subtleLink}>Today</Link> : null}
          <Link href={href(addDays(date, 1))} className={styles.subtleLink} aria-label="Next day">{dayLabel(addDays(date, 1), { weekday: 'short' })} <ChevronRight size={16} aria-hidden="true" /></Link>
        </nav>
      </header>
      <nav className={styles.filterTabs} aria-label="Planner view">
        <Link href={plannerHref(date, today)} className={styles.filterTab} aria-current={view === 'list' ? 'page' : undefined}>List</Link>
        <Link href={timelineHref(date, today)} className={styles.filterTab} aria-current={view === 'timeline' ? 'page' : undefined}>Timeline</Link>
      </nav>
    </>
  )
}
