'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import styles from '@/components/layout/page.module.css'
import { Button } from '@/components/ui/button'
import { Figures } from '@/components/ui/figures'
import { refreshGroupAction } from '../group-actions'
import { formatFocus, memberStatus, type GroupMember } from '../group-domain'
import { pollWhileVisible, withTimeout } from '../group-refresh'
import g from '../groups.module.css'

const EVERY_MS = 30_000
const GIVE_UP_MS = 15_000

type Props = {
  groupId: string
  /** 'failed' when the page itself could not load them; the next refresh tries again. */
  members: GroupMember[] | 'failed'
  loadedAt: string
  timeZone: string
}

function MemberRow({ member }: { member: GroupMember }) {
  const status = memberStatus(member)
  return (
    <li className={styles.questRow}>
      <div>
        <h3>{member.public_name}{member.is_me ? ' (you)' : ''}</h3>
        <div className={styles.questMeta}>
          <span className={`${styles.statusBadge} ${status.state === 'active' ? g.active : ''}`} data-status={status.state}>{status.label}</span>
          {status.detail ? <span className={g.detail}>{status.detail}</span> : null}
          {member.is_manager ? <span>Manages the group</span> : null}
        </div>
      </div>
      <p className={styles.questAside}><span>Today <Figures>{formatFocus(member.today_seconds)}</Figures></span></p>
    </li>
  )
}

/**
 * Who is studying now. Refreshes by itself while the page is visible. The list is not a live region, so screen
 * readers hear nothing on an ordinary refresh, only when updates start to fail.
 */
export function LiveMembers({ groupId, members, loadedAt, timeZone }: Props) {
  const [shown, setShown] = useState({ members, loadedAt })
  const [state, setState] = useState<'ok' | 'failed' | 'gone'>('ok')
  const [paused, setPaused] = useState(false)

  // The page was loaded again, for example after removing someone: its data replaces what is shown.
  const [pageLoad, setPageLoad] = useState(loadedAt)
  if (pageLoad !== loadedAt) {
    setPageLoad(loadedAt)
    setShown({ members, loadedAt })
    setState('ok')
  }

  const gone = state === 'gone'
  useEffect(() => {
    if (paused || gone) return
    let current = true
    const refresh = async () => {
      const answer = await withTimeout(refreshGroupAction(groupId), GIVE_UP_MS).catch(() => ({ status: 'failed' as const }))
      if (!current) return
      setState(answer.status)
      if (answer.status === 'ok') setShown({ members: answer.members, loadedAt: answer.loadedAt })
    }
    const age = Date.now() - Date.parse(loadedAt)
    const stop = pollWhileVisible({ page: document, every: EVERY_MS, firstIn: Math.min(EVERY_MS, Math.max(0, EVERY_MS - age)), run: refresh })
    return () => {
      current = false
      stop()
    }
  }, [groupId, loadedAt, paused, gone])

  // The same clock on the server and in the browser, whatever language the browser is set to.
  const updatedAt = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(shown.loadedAt))
  const active = shown.members === 'failed' ? 0 : shown.members.filter((member) => member.state === 'focus').length

  return (
    <section className={styles.panel} aria-labelledby="members-title">
      <div className={styles.sectionHeader}>
        <h2 id="members-title">Who is studying</h2>
        {!gone && shown.members !== 'failed' ? <span className={styles.itemMeta}><Figures>{`${active} active now`}</Figures></span> : null}
      </div>
      {/* Always present, so its text is announced when it changes and only then. */}
      <div role="status" className={g.updateMessage}>
        {state === 'failed' ? <p className={styles.errorNotice}>The latest update did not come through, so this may be out of date. {paused ? 'Resume updates to try again.' : 'Trying again about every 30 seconds.'}</p> : null}
        {gone ? <p className={styles.errorNotice}>You are no longer in this group, or it was deleted.</p> : null}
      </div>
      {gone ? <Link href="/groups" className={styles.subtleLink}>Your groups</Link> : (
        <>
          {shown.members === 'failed'
            ? <p className={styles.mutedNote}>The members could not be loaded. Nothing was changed.</p>
            : <ul className={styles.questList}>{shown.members.map((member) => <MemberRow key={member.profile_id} member={member} />)}</ul>}
          <div className={g.updates}>
            <p className={styles.mutedNote}>
              {paused ? 'Updates are paused.' : 'Updates about every 30 seconds while this page is open, so it is not instant.'}
              {shown.members !== 'failed' ? <> Last updated <time dateTime={shown.loadedAt}>{updatedAt}</time>.</> : null}
              {' '}Today starts at 00:00 UTC for everyone.
            </p>
            <Button type="button" variant="outline" size="sm" onClick={() => setPaused(!paused)}>{paused ? 'Resume updates' : 'Pause updates'}</Button>
          </div>
        </>
      )}
    </section>
  )
}
