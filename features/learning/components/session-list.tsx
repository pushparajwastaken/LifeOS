import Link from 'next/link'
import { RotateCcw, Trash2 } from 'lucide-react'
import { SubmitButton } from '@/features/quests/components/submit-button'
import { QUEST_PILLAR_LABELS, type QuestPillar } from '@/features/quests/quest-domain'
import styles from '@/components/layout/page.module.css'
import { deleteSessionAction, updateSessionAction } from '../learning-actions'
import { SESSION_TYPE_LABELS, formatDuration, groupByLocalDate } from '../learning-domain'
import type { ResourceOption } from '@/features/resources/resource-service'
import type { QuestOption, SessionView, SubjectOption } from '../learning-service'
import { SessionForm } from './session-form'

type SessionListProps = {
  sessions: SessionView[]
  timeZone: string
  today: string
  returnTo: string
  quests: QuestOption[]
  resources?: ResourceOption[]
  subjects?: SubjectOption[]
  showQuest: boolean
}

function resourceTitleFor(session: SessionView, resources: ResourceOption[]): string | null {
  if (!session.resource_id) return null
  return session.resourceTitle ?? resources.find((resource) => resource.id === session.resource_id)?.title ?? null
}

function formatDay(dateKey: string, today: string): string {
  if (dateKey === today) return 'Today'
  return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(`${dateKey}T00:00:00Z`))
}

export function SessionList({ sessions, timeZone, today, returnTo, quests, resources = [], subjects = [], showQuest }: SessionListProps) {
  const timeFormat = new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: '2-digit' })
  const subjectNames = new Map(subjects.map((subject) => [subject.id, subject.name]))
  return (
    <div>
      {groupByLocalDate(sessions).map((group) => (
        <div key={group.date} className={styles.dayGroup}>
          <h3 className={styles.subheading}>
            {formatDay(group.date, today)} <span className={styles.count}>{formatDuration(group.items.reduce((t, s) => t + s.minutes, 0))}</span>
          </h3>
          <ul className={styles.itemList}>
            {group.items.map((session) => {
              const label = session.topic || session.questTitle || 'Learning session'
              const subject = session.subject_id ? subjectNames.get(session.subject_id) : undefined
              return (
                <li key={session.id} className={styles.checkItem}>
                  <span className={styles.statusBadge}>{formatDuration(session.minutes)}</span>
                  <details>
                    <summary className={styles.itemTitle}>
                      {label}
                      <span className={styles.itemMeta}>
                        {[
                          SESSION_TYPE_LABELS[session.session_type],
                          timeFormat.format(new Date(session.started_at)),
                          showQuest && session.quest_id ? (session.questTitle ?? 'Quest') : null,
                          subject && subject !== label ? subject : null,
                          !session.quest_id ? 'Standalone' : null,
                          resourceTitleFor(session, resources) ? `With ${resourceTitleFor(session, resources)}` : null,
                          !session.quest_id && session.pillar ? QUEST_PILLAR_LABELS[session.pillar as QuestPillar] : null,
                        ].filter(Boolean).join(' · ')}
                      </span>
                    </summary>
                    {session.notes ? <p className={styles.description}>{session.notes}</p> : null}
                    {showQuest && session.quest_id ? <Link className={styles.subtleLink} href={`/quests/${session.quest_id}`}>Open quest</Link> : null}
                    <SessionForm
                      action={updateSessionAction}
                      timeZone={timeZone}
                      today={today}
                      returnTo={returnTo}
                      quests={quests}
                      resources={resources}
                      subjects={subjects}
                      session={session}
                      submitLabel="Save session"
                    />
                  </details>
                  <form action={deleteSessionAction}>
                    <input type="hidden" name="sessionId" value={session.id} />
                    <input type="hidden" name="returnTo" value={returnTo} />
                    <button type="submit" className={styles.iconButton} aria-label={`Delete session “${label}”`}><Trash2 size={15} aria-hidden="true" /></button>
                  </form>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </div>
  )
}

export function UndoDeleteForm({ sessionId, returnTo, action }: { sessionId: string; returnTo: string; action: (formData: FormData) => Promise<void> }) {
  return (
    <form action={action} className={styles.undoForm}>
      <input type="hidden" name="sessionId" value={sessionId} />
      <input type="hidden" name="returnTo" value={returnTo} />
      <SubmitButton variant="outline" size="sm" pendingLabel="Restoring…"><RotateCcw size={13} aria-hidden="true" /> Undo</SubmitButton>
    </form>
  )
}
