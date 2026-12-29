import styles from '@/components/layout/page.module.css'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { SubmitButton } from '@/features/quests/components/submit-button'
import { deleteGroupAction, removeMemberAction, renameGroupAction, resetInviteAction } from '../group-actions'
import { GROUP_LIMITS, invitePath } from '../group-domain'
import type { GroupPageData } from '../group-service'
import { CopyLink } from './copy-link'

type Props = { data: GroupPageData; timeZone: string; siteUrl: string; notice?: string }

function Invitation({ data, timeZone, siteUrl }: Omit<Props, 'notice'>) {
  const { group, invite, loadedAt } = data
  const link = invite === 'failed' ? null : invite
  const expired = Boolean(link?.expires_at && Date.parse(link.expires_at) <= Date.parse(loadedAt))
  const working = link && !expired
  const ends = link?.expires_at ? new Intl.DateTimeFormat('en-US', { timeZone, month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(link.expires_at)) : null
  return (
    <section className={styles.panel} id="invitation" aria-labelledby="invitation-title">
      <div className={styles.sectionHeader}><h2 id="invitation-title">Invitation link</h2></div>
      {invite === 'failed' ? <p className={styles.errorNotice} role="alert">The invitation could not be loaded. Refresh to try again before making a new one.</p> : null}
      {working ? (
        <>
          <p className={styles.mutedNote}>Anyone with a LifeOS account and this link can join, up to {GROUP_LIMITS.members} members. {ends ? `It works until ${ends}.` : 'It does not expire.'}</p>
          <CopyLink url={`${siteUrl}${invitePath(link.token)}`} />
        </>
      ) : null}
      {invite !== 'failed' && !working ? <p className={styles.mutedNote}>{expired ? `The last link expired on ${ends}.` : 'There is no working link.'} Make one to invite people.</p> : null}
      <details className={styles.createDetails} open={(invite !== 'failed' && !working) || undefined}>
        <summary>{working ? 'Replace the link' : 'Make a link'}</summary>
        <form action={resetInviteAction} className={styles.editorForm}>
          <input type="hidden" name="groupId" value={group.group_id} />
          <Field>
            <FieldLabel htmlFor="invite-days">Days until it expires</FieldLabel>
            <Input id="invite-days" name="days" type="number" inputMode="numeric" min={1} max={GROUP_LIMITS.inviteDays} defaultValue={GROUP_LIMITS.defaultInviteDays} aria-describedby="invite-days-hint" />
            <FieldDescription id="invite-days-hint">From 1 to {GROUP_LIMITS.inviteDays}. Not used when the link never expires.</FieldDescription>
          </Field>
          <div className={styles.confirmRow}><label><input type="checkbox" name="never" value="yes" /> Never expires</label></div>
          <div className={styles.editorFooter}>
            <SubmitButton variant={working ? 'outline' : 'default'} pendingLabel="Making the link…">{working ? 'Replace link' : 'Make link'}</SubmitButton>
            {working ? <p>The current link stops working at once. Members stay.</p> : null}
          </div>
        </form>
      </details>
    </section>
  )
}

/** Only for the manager. The database checks that again for every change. */
export function ManageGroup({ data, timeZone, siteUrl, notice }: Props) {
  const { group, members } = data
  const others = members === 'failed' ? [] : members.filter((member) => !member.is_me)
  return (
    <>
      <Invitation data={data} timeZone={timeZone} siteUrl={siteUrl} />
      <section className={styles.panel} id="manage-group" aria-labelledby="manage-title">
        <div className={styles.sectionHeader}><h2 id="manage-title">Manage the group</h2></div>
        <div className={styles.foldList}>
          <details open={notice === 'group-invalid' || undefined}>
            <summary>Rename</summary>
            <form action={renameGroupAction} className={styles.editorForm}>
              <input type="hidden" name="groupId" value={group.group_id} />
              <Field>
                <FieldLabel htmlFor="group-name">Group name</FieldLabel>
                <Input key={group.name} id="group-name" name="name" required maxLength={GROUP_LIMITS.name} defaultValue={group.name} autoComplete="off" />
              </Field>
              <div><SubmitButton variant="outline" pendingLabel="Saving…">Save name</SubmitButton></div>
            </form>
          </details>
          <details>
            <summary>Remove a member</summary>
            {others.length > 0 ? (
              <form action={removeMemberAction} className={styles.editorForm}>
                <input type="hidden" name="groupId" value={group.group_id} />
                <Field>
                  <FieldLabel htmlFor="remove-member">Member</FieldLabel>
                  <select id="remove-member" name="profileId" className={styles.nativeSelect} required defaultValue="">
                    <option value="" disabled>Choose a member</option>
                    {others.map((member) => <option key={member.profile_id} value={member.profile_id}>{member.public_name}</option>)}
                  </select>
                </Field>
                <p className={styles.mutedNote}>They can no longer see the group. The invitation link stops working too, so they cannot use it to come back.</p>
                <div className={styles.confirmRow}>
                  <label><input type="checkbox" name="confirm" value="remove" required /> Remove this member and end the link</label>
                  <SubmitButton variant="destructive" size="sm" pendingLabel="Removing…">Remove member</SubmitButton>
                </div>
              </form>
            ) : <p className={styles.mutedNote}>{members === 'failed' ? 'The members could not be loaded. Refresh to try again.' : 'There is nobody else in the group.'}</p>}
          </details>
          <details open={notice === 'delete-confirm' || undefined}>
            <summary>Delete the group</summary>
            <p className={styles.mutedNote}>The group, its board and its invitation disappear for all {group.members} {group.members === 1 ? 'member' : 'members'}. Everyone keeps their own sessions.</p>
            <form action={deleteGroupAction} className={styles.confirmRow}>
              <input type="hidden" name="groupId" value={group.group_id} />
              <label><input type="checkbox" name="confirm" value="delete" required /> Delete for everyone (cannot be undone)</label>
              <SubmitButton variant="destructive" size="sm" pendingLabel="Deleting…">Delete group</SubmitButton>
            </form>
          </details>
        </div>
      </section>
    </>
  )
}
