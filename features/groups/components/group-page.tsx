import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import styles from '@/components/layout/page.module.css'
import { StatLine } from '@/components/ui/stat-line'
import { SubmitButton } from '@/features/quests/components/submit-button'
import { leaveGroupAction } from '../group-actions'
import { BOARD_PERIODS, BOARD_PERIOD_LABELS, formatFocus, type BoardPeriod } from '../group-domain'
import type { BoardRow, GroupPageData } from '../group-service'
import g from '../groups.module.css'
import { GroupNotice } from './group-notice'
import { memberCount } from './groups-list'
import { LiveMembers } from './live-members'
import { ManageGroup } from './manage-group'

type Props = { data: GroupPageData; period: BoardPeriod; timeZone: string; siteUrl: string; notice?: string }

function Board({ rows, period, groupId }: { rows: BoardRow[] | 'failed'; period: BoardPeriod; groupId: string }) {
  return (
    <section className={styles.panel} id="board" aria-labelledby="board-title">
      <div className={styles.sectionHeader}><h2 id="board-title">Group board</h2></div>
      <nav className={styles.filterTabs} aria-label="Board period">
        {BOARD_PERIODS.map((option) => (
          <Link key={option} href={`/groups/${groupId}?period=${option}`} scroll={false} className={styles.filterTab} aria-current={option === period ? 'page' : undefined}>{BOARD_PERIOD_LABELS[option]}</Link>
        ))}
      </nav>
      {rows === 'failed' ? <p className={styles.errorNotice} role="alert">The board could not be loaded. Refresh to try again.</p> : null}
      {rows !== 'failed' && rows.length > 0 ? (
        <table className={g.board}>
          <caption className="sr-only">Focus time, {BOARD_PERIOD_LABELS[period].toLowerCase()}</caption>
          <thead><tr><th scope="col">Place</th><th scope="col">Name</th><th scope="col">Focus</th></tr></thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.profile_id} data-me={row.is_me || undefined}>
                <td className="num">{row.place}</td>
                <th scope="row">{row.public_name}{row.is_me ? ' (you)' : ''}</th>
                <td className="num">{formatFocus(row.seconds)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      {rows !== 'failed' && rows.length === 0 ? <p className={styles.heroCopy}>No finished focus time in this period yet.</p> : null}
      <p className={styles.heroCopy}>Counts finished time from the focus timer, not sessions typed in by hand. Days start at 00:00 UTC and weeks on Monday. Reload the page to see new results.</p>
    </section>
  )
}

function LeaveGroup({ data }: { data: GroupPageData }) {
  const { group } = data
  const last = group.members === 1
  const consequence = last
    ? 'You are the only member, so leaving deletes the group.'
    : group.is_manager
      ? 'The member who has been here longest will manage the group, and the invitation link will stop working.'
      : 'You will need a working invitation link to come back.'
  return (
    <section className={styles.panel} id="leave-group" aria-labelledby="leave-title">
      <div className={styles.sectionHeader}><h2 id="leave-title">Leave this group</h2></div>
      <p className={styles.mutedNote}>This group stops showing your name, focus time and timer. {consequence}</p>
      <form action={leaveGroupAction} className={styles.confirmRow}>
        <input type="hidden" name="groupId" value={group.group_id} />
        <label><input type="checkbox" name="confirm" value="leave" required /> {last ? 'Leave and delete the group' : 'Leave the group'}</label>
        <SubmitButton variant="outline" size="sm" pendingLabel="Leaving…">Leave group</SubmitButton>
      </form>
    </section>
  )
}

export function GroupPage({ data, period, timeZone, siteUrl, notice }: Props) {
  const { group } = data
  return (
    <div className={styles.page}>
      <Link href="/groups" className={styles.subtleLink}><ArrowLeft size={14} aria-hidden="true" /> Study groups</Link>
      <header className={styles.hero}>
        <div>
          <h1>{group.name}</h1>
          <StatLine parts={[memberCount(group.members), group.is_manager && 'You manage this group']} />
        </div>
      </header>

      <GroupNotice notice={notice} />

      <LiveMembers groupId={group.group_id} members={data.members} loadedAt={data.loadedAt} timeZone={timeZone} />
      <Board rows={data.board} period={period} groupId={group.group_id} />
      {group.is_manager ? <ManageGroup data={data} timeZone={timeZone} siteUrl={siteUrl} notice={notice} /> : null}
      <LeaveGroup data={data} />
    </div>
  )
}
