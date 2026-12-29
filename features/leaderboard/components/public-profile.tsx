import Link from 'next/link'
import styles from '@/components/layout/page.module.css'
import { PERIOD_LABELS, focusLabel, rankBadge } from '../leaderboard-domain'
import type { PeriodStanding, PublicProfile } from '../leaderboard-service'
import b from '../leaderboard.module.css'

function PeriodCard({ standing: { period, seconds, place, participants } }: { standing: PeriodStanding }) {
  const badge = rankBadge(place, participants, period)
  return (
    <li className={`${styles.panel} ${b.period}`}>
      <h2>{PERIOD_LABELS[period]}</h2>
      <p className={b.time}>{focusLabel(seconds)}</p>
      {badge ? (
        <>
          <p className={b.badge} data-first={place === 1}>{badge.title}</p>
          <p className={b.badgeDetail}>{badge.detail}</p>
        </>
      ) : <p className={b.badgeDetail}>No timed focus yet, so no place.</p>}
    </li>
  )
}

export function PublicProfileView({ profile }: { profile: PublicProfile }) {
  return (
    <div className={styles.page}>
      <header className={styles.hero}>
        <div>
          <p className={styles.kicker}><Link className={styles.subtleLink} href="/leaderboard">Leaderboard</Link></p>
          <h1><bdi>{profile.name}</bdi></h1>
          <p className={styles.heroCopy}>Focus recorded by the timer, study and work together.</p>
        </div>
      </header>

      {profile.isMe ? (
        <p className={styles.notice}>
          {profile.visible ? 'This is your profile, as other people in LifeOS see it.' : 'Only you can see this page. Your profile is hidden from others because you are not on the leaderboard.'}
          {' '}<Link className={b.inlineLink} href="/settings#sharing">Change what you share</Link>
        </p>
      ) : null}

      {/* A hidden profile has no totals: the database only counts people who take part, and "0 min" would be wrong. */}
      {profile.visible
        ? <ul className={b.periods}>{profile.periods.map((standing) => <PeriodCard key={standing.period} standing={standing} />)}</ul>
        : <p className={styles.mutedNote}>Your focus time and places appear here once you join the leaderboard. Timers you already finished in the current periods will count.</p>}
    </div>
  )
}
