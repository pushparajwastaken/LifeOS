import Link from 'next/link'
import styles from '@/components/layout/page.module.css'
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { Figures } from '@/components/ui/figures'
import { StatLine } from '@/components/ui/stat-line'
import { BOARD_SIZE, KINDS, KIND_LABELS, MAX_DAY_HOURS, PERIODS, PERIOD_LABELS, boardHref, focusLabel, resetLabel, type Kind, type Period } from '../leaderboard-domain'
import type { BoardRow, Leaderboard } from '../leaderboard-service'
import b from '../leaderboard.module.css'

type Props = { board: Leaderboard; period: Period; kind: Kind; sharing: boolean; now: Date; timeZone: string }

function Row({ row }: { row: BoardRow }) {
  return (
    <tr className={row.isMe ? b.mine : undefined}>
      <td className="num">{row.place.toLocaleString('en-US')}</td>
      <th scope="row">
        <Link className={b.name} href={`/people/${row.profileId}`}><bdi>{row.name}</bdi></Link>
        {row.isMe ? <span className={`${styles.statusBadge} ${b.you}`}>You</span> : null}
      </th>
      <td><Figures>{focusLabel(row.seconds)}</Figures></td>
    </tr>
  )
}

export function LeaderboardBoard({ board, period, kind, sharing, now, timeZone }: Props) {
  const when = PERIOD_LABELS[period].toLowerCase()
  const what = kind === 'all' ? 'timed focus' : `timed ${kind} focus`
  const { me, participants } = board
  return (
    <div className={styles.page}>
      <header className={styles.hero}>
        <div>
          <h1>Leaderboard</h1>
          <p className={styles.heroCopy}>Focus time of the people who chose to take part.</p>
          {me ? <StatLine parts={[`You are #${me.place.toLocaleString('en-US')} of ${participants.toLocaleString('en-US')} ${when}`, focusLabel(me.seconds)]} /> : null}
        </div>
      </header>

      {sharing ? null : (
        <section className={styles.panel} aria-labelledby="join-title">
          <div className={styles.sectionHeader}><h2 id="join-title">You are not on the leaderboard</h2></div>
          <p className={styles.mutedNote}>You can look without joining. To take part, choose a public name in Settings and turn on the leaderboard. Until then, nobody sees you here.</p>
          <div className={styles.inlineForm}><Link href="/settings#sharing" className={styles.primaryLink}>Join the leaderboard</Link></div>
        </section>
      )}

      <section className={styles.panel} aria-labelledby="board-title">
        <div className={styles.sectionHeader}><h2 id="board-title">{PERIOD_LABELS[period]}{kind === 'all' ? '' : `: ${KIND_LABELS[kind].toLowerCase()}`}</h2></div>
        <div className={b.filters}>
          <nav className={styles.filterTabs} aria-label="Period">
            {PERIODS.map((item) => <Link key={item} href={boardHref(item, kind)} scroll={false} className={styles.filterTab} aria-current={item === period ? 'page' : undefined}>{PERIOD_LABELS[item]}</Link>)}
          </nav>
          <nav className={styles.filterTabs} aria-label="Kind of focus">
            {KINDS.map((item) => <Link key={item} href={boardHref(period, item)} scroll={false} className={styles.filterTab} aria-current={item === kind ? 'page' : undefined}>{KIND_LABELS[item]}</Link>)}
          </nav>
        </div>

        {sharing && !me ? <p className={styles.mutedNote}>You have no {what} {when} yet. Run the focus timer for at least a minute to get a place.</p> : null}

        {board.rows.length > 0 ? (
          <table className={b.board}>
            <caption className="sr-only">People by {what} {when}, most first. Equal times share a place.</caption>
            <thead><tr><th scope="col">Place</th><th scope="col">Name</th><th scope="col">Focus time</th></tr></thead>
            <tbody>{board.rows.map((row) => <Row key={row.profileId} row={row} />)}</tbody>
          </table>
        ) : (
          <Empty className={styles.emptyState}>
            <EmptyHeader>
              <EmptyTitle>Nobody has a place {when} yet</EmptyTitle>
              <EmptyDescription>The board fills up as people who take part finish focus timers. The first one takes first place.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}
      </section>

      <section className={styles.panel} aria-labelledby="rules-title">
        <div className={styles.sectionHeader}><h2 id="rules-title">How it works</h2></div>
        <ul className={b.rules}>
          <li>Only focus recorded by the timer counts. Time you type in stays in your log but is not ranked.</li>
          <li>A day counts {MAX_DAY_HOURS} hours at most.</li>
          <li>Places are decided to the second, and equal times share a place. The first {BOARD_SIZE} places are listed, and your own wherever it is.</li>
          <li>Everyone has the same periods: days follow UTC and weeks start on Monday.</li>
          <li>{PERIOD_LABELS[period]} resets on {resetLabel(period, now, timeZone)}, in your timezone ({timeZone.replaceAll('_', ' ')}).</li>
        </ul>
      </section>
    </div>
  )
}
