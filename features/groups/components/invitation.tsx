import Link from 'next/link'
import styles from '@/components/layout/page.module.css'
import { StatLine } from '@/components/ui/stat-line'
import { SubmitButton } from '@/features/quests/components/submit-button'
import { joinGroupAction } from '../group-actions'
import { GROUP_LIMITS } from '../group-domain'
import type { InvitedGroup, SharingProfile } from '../group-service'
import g from '../groups.module.css'
import { GroupNotice, NeedsName } from './group-notice'
import { memberCount } from './groups-list'

type Props = { token: string; group: InvitedGroup | null; profile: SharingProfile | null; notice?: string }

function WhatMembersSee({ profile }: { profile: SharingProfile | null }) {
  return (
    <section className={styles.panel} aria-labelledby="sharing-title">
      <div className={styles.sectionHeader}><h2 id="sharing-title">What members will see</h2></div>
      <p className={styles.mutedNote}>Everyone in the group, including people who join later, can see:</p>
      <ul className={g.seen}>
        <li>your public name{profile ? <>, <strong className={g.detail}>{profile.public_name}</strong></> : null}</li>
        <li>your focus time for today, this week, this month and this year, including time from before you joined</li>
        <li>whether your focus timer is running, on a break or paused, for how long, and whether it is study or work</li>
        <li>{profile?.show_subject ? 'the subject you are studying, because you allow it in Settings' : 'the subject you are studying, but only if you allow it in Settings. It is off now'}</li>
      </ul>
      <p className={styles.mutedNote}>They never see your email address, tasks, notes or habits. You can leave at any time, which ends sharing with this group. The app-wide leaderboard is a separate choice in Settings.</p>
    </section>
  )
}

function NextStep({ token, group, profile }: { token: string; group: InvitedGroup; profile: SharingProfile | null }) {
  if (group.already_member) {
    return <div><p className={styles.mutedNote}>You are already in this group.</p><div className={styles.confirmRow}><Link href={`/groups/${group.group_id}`} className={styles.primaryLink}>Open the group</Link></div></div>
  }
  if (group.members >= GROUP_LIMITS.members) return <p className={styles.notice}>This group is full. It already has {GROUP_LIMITS.members} members.</p>
  if (!profile) return <div><NeedsName then="Then open this invitation link again to join." /></div>
  return (
    <form action={joinGroupAction} className={styles.actions}>
      <input type="hidden" name="token" value={token} />
      <SubmitButton size="lg" pendingLabel="Joining…">Join group</SubmitButton>
      <Link href="/groups" className={styles.subtleLink}>Not now</Link>
    </form>
  )
}

/** The page behind an invitation link. Opening it changes nothing: joining takes the button. */
export function Invitation({ token, group, profile, notice }: Props) {
  if (!group) {
    return (
      <div className={styles.page}>
        <header className={styles.hero}>
          <div>
            <h1>This invitation does not work</h1>
            <p className={styles.heroCopy}>It has expired or was replaced. Ask the person who sent it for a new link.</p>
          </div>
        </header>
        <div><Link href="/groups" className={styles.subtleLink}>Your groups</Link></div>
      </div>
    )
  }
  return (
    <div className={styles.page}>
      <header className={styles.hero}>
        <div>
          <p className={styles.kicker}>Study group invitation</p>
          <h1>{group.name}</h1>
          <StatLine parts={[memberCount(group.members)]} />
        </div>
      </header>
      <GroupNotice notice={notice} />
      {group.already_member ? null : <WhatMembersSee profile={profile} />}
      <NextStep token={token} group={group} profile={profile} />
    </div>
  )
}
