import { Timer } from 'lucide-react'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { FocusStart } from '@/features/focus/components/focus-start'
import type { FocusStartData } from '@/features/focus/focus-service'
import { SubmitButton } from '@/features/quests/components/submit-button'
import { resolveNotice } from '@/features/quests/quest-notices'
import { PageName } from '@/components/layout/page-name'
import styles from '@/components/layout/page.module.css'
import { logSessionAction, purgeSessionAction, restoreSessionAction } from '../learning-actions'
import { SESSION_TYPE_LABELS, formatDuration, restoreDeadline } from '../learning-domain'
import type { LearningLogData } from '../learning-service'
import { SessionForm } from './session-form'
import { SessionList, UndoDeleteForm } from './session-list'
import { AddPanel } from '@/components/ui/add-panel'
import { addPanelOpen } from '@/features/pillars/add-panel-open'
import { StatLine } from '@/components/ui/stat-line'
import { plural } from '@/features/pillars/pillar-domain'

type LearningLogProps = { data: LearningLogData; focus: FocusStartData; timeZone: string; notice?: string; undoId?: string }

export function LearningLog({ data, focus, timeZone, notice, undoId }: LearningLogProps) {
  // The address keeps the notice, so "Timer started" would still show after that timer has ended.
  const message = notice === 'focus-started' && focus.snapshot?.timer === null ? null : resolveNotice(notice)
  const aboutFocus = notice?.startsWith('focus-') ?? false
  const dateFormat = new Intl.DateTimeFormat('en-US', { timeZone, month: 'short', day: 'numeric' })
  return (
    <div className={styles.page}>
      <header className={styles.hero}>
        <div>
          <h1><PageName classic="Learning log" /></h1>
          <StatLine parts={[`${formatDuration(data.week.minutes)} this week`, plural(data.week.sessions, 'session'), `${data.week.activeDays} / 7 active days`]} />
        </div>
      </header>

      {message ? (
        <div className={message.tone === 'error' ? styles.errorNotice : styles.notice} role={message.tone === 'error' ? 'alert' : 'status'}>
          {message.text}{' '}
          {notice === 'session-deleted' && undoId ? <UndoDeleteForm sessionId={undoId} returnTo="/learning" action={restoreSessionAction} /> : null}
        </div>
      ) : null}
      {data.hasLoadError ? <p className={styles.errorNotice} role="alert">Some sessions could not be loaded. Refresh to try again; nothing was changed.</p> : null}

      <FocusStart data={focus} subjects={data.subjects} quests={data.quests} open={aboutFocus && addPanelOpen(message)} />

      <section className={styles.panel} aria-labelledby="log-session-title">
        <AddPanel label="Log learning session" summaryId="log-session-title" open={!aboutFocus && addPanelOpen(message)}>
        <SessionForm action={logSessionAction} timeZone={timeZone} today={data.week.today} returnTo="/learning" quests={data.quests} resources={data.resources} subjects={data.subjects} submitLabel="Log session" />
        </AddPanel>
      </section>

      <section className={styles.panel} aria-labelledby="history-title">
        <div className={styles.sectionHeader}><h2 id="history-title">Your sessions</h2></div>
        {data.sessions.length > 0 ? (
          <SessionList sessions={data.sessions} timeZone={timeZone} today={data.week.today} returnTo="/learning" quests={data.quests} resources={data.resources} subjects={data.subjects} showQuest />
        ) : (
          <Empty className={styles.emptyState}>
            <EmptyHeader>
              <EmptyMedia variant="icon"><Timer aria-hidden="true" /></EmptyMedia>
              <EmptyTitle>No learning sessions yet</EmptyTitle>
              <EmptyDescription>Log the next time you study, practise or build something, even for ten minutes.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}
      </section>

      <section className={styles.panel} aria-labelledby="deleted-title">
        <div className={styles.sectionHeader}><h2 id="deleted-title">Recently deleted</h2></div>
        {data.deleted.length > 0 ? (
          <ul className={styles.itemList}>
            {data.deleted.map((session) => (
              <li key={session.id} className={styles.linkRow}>
                <span>
                  {session.topic || session.questTitle || 'Learning session'} · {formatDuration(session.duration_minutes)} · {SESSION_TYPE_LABELS[session.session_type]}
                  <span className={styles.itemMeta}>Restorable until {dateFormat.format(restoreDeadline(session.deleted_at))}</span>
                </span>
                <span className={styles.statusActions}>
                  <UndoDeleteForm sessionId={session.id} returnTo="/learning" action={restoreSessionAction} />
                  <form action={purgeSessionAction}>
                    <input type="hidden" name="sessionId" value={session.id} />
                    <input type="hidden" name="returnTo" value="/learning" />
                    <input type="hidden" name="confirm" value="purge" />
                    <SubmitButton variant="ghost" size="sm" pendingLabel="Deleting…" ariaLabel="Delete permanently">Delete permanently</SubmitButton>
                  </form>
                </span>
              </li>
            ))}
          </ul>
        ) : <p className={styles.mutedNote}>Nothing here. Deleted sessions can be restored for 30 days.</p>}
      </section>
    </div>
  )
}

