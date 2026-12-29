import Link from 'next/link'
import { Plus, Users } from 'lucide-react'
import styles from '@/components/layout/page.module.css'
import { AddPanel } from '@/components/ui/add-panel'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { StatLine } from '@/components/ui/stat-line'
import { addPanelOpen } from '@/features/pillars/add-panel-open'
import { SubmitButton } from '@/features/quests/components/submit-button'
import { resolveNotice } from '@/features/quests/quest-notices'
import { createGroupAction } from '../group-actions'
import { GROUP_LIMITS } from '../group-domain'
import type { GroupSummary } from '../group-service'
import { GroupNotice, NeedsName } from './group-notice'

export const memberCount = (count: number) => `${count} ${count === 1 ? 'member' : 'members'}`

export function GroupsList({ groups, hasName, notice }: { groups: GroupSummary[]; hasName: boolean; notice?: string }) {
  return (
    <div className={styles.page}>
      <header className={styles.hero}>
        <div>
          <h1>Study groups</h1>
          <StatLine parts={[`${groups.length} of ${GROUP_LIMITS.groups} groups`]} />
        </div>
      </header>

      <GroupNotice notice={notice} />

      <section className={styles.panel} aria-labelledby="groups-title">
        <div className={styles.sectionHeader}><h2 id="groups-title">Your groups</h2></div>
        {groups.length > 0 ? (
          <ul className={styles.questList}>
            {groups.map((group) => (
              <li key={group.group_id} className={styles.questRow}>
                <div>
                  <Link href={`/groups/${group.group_id}`}><h3>{group.name}</h3></Link>
                  <div className={styles.questMeta}>
                    <span>{memberCount(group.members)}</span>
                    {group.is_manager ? <span>You manage this group</span> : null}
                  </div>
                </div>
                <p className={styles.questAside}>{group.active_now > 0 ? `${group.active_now} with a timer running` : 'Nobody has a timer running'}</p>
              </li>
            ))}
          </ul>
        ) : (
          <Empty className={styles.emptyState}>
            <EmptyHeader>
              <EmptyMedia variant="icon"><Users aria-hidden="true" /></EmptyMedia>
              <EmptyTitle>No groups yet</EmptyTitle>
              <EmptyDescription>Start one and invite people with a link, or open a link someone sent you. Members see each other’s focus time and whether a timer is running.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}
      </section>

      <section className={styles.panel} id="new-group" aria-labelledby="new-group-heading">
        {hasName ? (
          <AddPanel label="Start a group" summaryId="new-group-heading" open={addPanelOpen(resolveNotice(notice), groups.length === 0)}>
            <form action={createGroupAction} className={styles.editorForm}>
              <Field>
                <FieldLabel htmlFor="new-group-name">Group name</FieldLabel>
                <Input id="new-group-name" name="name" required maxLength={GROUP_LIMITS.name} autoComplete="off" aria-describedby="new-group-hint" />
                <FieldDescription id="new-group-hint">Everyone in the group, and anyone with its invitation link, sees this name.</FieldDescription>
              </Field>
              <div className={styles.editorFooter}><SubmitButton pendingLabel="Creating…"><Plus size={15} aria-hidden="true" /> Create group</SubmitButton></div>
            </form>
          </AddPanel>
        ) : (
          <>
            <div className={styles.sectionHeader}><h2 id="new-group-heading">Start a group</h2></div>
            <NeedsName then="Then come back here to start a group." />
          </>
        )}
      </section>
    </div>
  )
}
