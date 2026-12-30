import Link from 'next/link'
import { ChevronRight, LogOut } from 'lucide-react'
import { signOutAction } from '@/app/auth/actions'
import styles from '@/components/layout/page.module.css'
import { formatMinutes } from '@/features/analytics/analytics-domain'
import type { WeekPace } from '@/features/analytics/study-domain'
import { SubmitButton } from '@/features/quests/components/submit-button'
import { ACCOUNT_SECTION, YOU_SECTIONS, type YouSection } from '../tools-domain'
import s from './you.module.css'

type LinkRow = { name: string; href: string; about: string }

export function LinkRows({ rows }: { rows: readonly LinkRow[] }) {
  return (
    <ul className={s.links}>
      {rows.map(({ name, href, about }) => (
        <li key={href}>
          <Link className={s.link} href={href}>
            <span><span className={s.name}>{name}</span><span className={s.about}>{about}</span></span>
            <ChevronRight size={18} aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  )
}

const toRows = (section: YouSection): LinkRow[] => section.links.map(({ label, href, about }) => ({ name: label, href, about }))

/** `pace` is null when the study time could not be read; the links still work. */
export function YouPage({ userName, userEmail, pace }: { userName: string; userEmail: string; pace: WeekPace | null }) {
  return (
    <div className={styles.page}>
      <header className={styles.hero}><div><h1>You</h1><p className={styles.heroCopy}>{userName}</p></div></header>

      <section className={styles.panel} aria-labelledby="account-heading">
        <div className={styles.sectionHeader}><h2 id="account-heading">{ACCOUNT_SECTION.heading}</h2></div>
        {userEmail ? <p className={`${styles.mutedNote} ${s.email}`}>Signed in as {userEmail}</p> : null}
        <LinkRows rows={toRows(ACCOUNT_SECTION)} />
        <form action={signOutAction} className={styles.inlineForm}>
          <SubmitButton variant="outline" pendingLabel="Signing out…"><LogOut size={16} aria-hidden="true" /> Sign out</SubmitButton>
        </form>
      </section>

      <section className={styles.panel} aria-labelledby="week-heading">
        <div className={styles.sectionHeader}><h2 id="week-heading">Studied this week</h2></div>
        {pace ? (
          <>
            <p className={s.total}>{formatMinutes(pace.thisWeek)}</p>
            {pace.lastWeekTotal ? <p className={styles.mutedNote}>Last week: {formatMinutes(pace.lastWeekByNow)} by this time, {formatMinutes(pace.lastWeekTotal)} in total.</p> : null}
            {pace.thisWeek ? null : <p className={styles.mutedNote}>Press Start on a to-do to time your study.</p>}
          </>
        ) : <p className={styles.errorNotice} role="alert">Your study time could not be loaded. Refresh to try again.</p>}
      </section>

      {YOU_SECTIONS.filter((section) => section !== ACCOUNT_SECTION).map((section) => (
        <section key={section.id} className={styles.panel} aria-labelledby={`${section.id}-heading`}>
          <div className={styles.sectionHeader}><h2 id={`${section.id}-heading`}>{section.heading}</h2></div>
          <LinkRows rows={toRows(section)} />
        </section>
      ))}
    </div>
  )
}
