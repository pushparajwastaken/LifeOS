import Link from 'next/link'
import { ArrowLeft, Trash2 } from 'lucide-react'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { percent, plural } from '@/features/pillars/pillar-domain'
import { IconSubmitButton } from '@/features/quests/components/icon-submit-button'
import { SubmitButton } from '@/features/quests/components/submit-button'
import { resolveNotice } from '@/features/quests/quest-notices'
import { PageName } from '@/components/layout/page-name'
import styles from '@/components/layout/page.module.css'
import {
  deleteAssessmentAction, deleteErrorAction, deleteRevisionAction, deleteSubjectAction, deleteTopicAction,
  setErrorStatusAction, setRevisionStatusAction, setTopicStatusAction, updateSubjectAction,
} from '../academic-actions'
import { ACADEMIC_LIMITS, ERROR_STATUSES, ERROR_STATUS_LABELS, SUBJECT_COLORS, TOPIC_STATUSES, TOPIC_STATUS_LABELS, isDue, scorePercent } from '../academic-domain'
import type { ExamRow } from '../exam-service'
import { SubjectDot } from './academic-overview'
import { ReviewButtons } from './review-buttons'
import { AddAssessmentForm, AddCardForm, AddMistakeForm, AddTopicForm, Hidden } from './subject-forms'
import { AddToSubject, SubjectExams, SubjectNotes, SubjectStudy, SubjectTasks, type SubjectDetailData } from './subject-sections'

const dateLabel = (key: string) => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(`${key}T00:00:00Z`))

function nextReviewLabel(iso: string | null, now: Date, timeZone: string): string {
  if (!iso) return 'New card'
  const days = Math.round((Date.parse(iso) - now.getTime()) / 86_400_000)
  if (days <= 0) return 'Due now'
  if (days === 1) return 'Due tomorrow'
  return `Due ${new Intl.DateTimeFormat('en-US', { timeZone, month: 'short', day: 'numeric' }).format(new Date(iso))}`
}

/** `exam` is a finished exam whose result is being added; it fills in the assessment form. */
export function SubjectDetail({ data, today, timeZone, notice, exam }: { data: SubjectDetailData; today: string; timeZone: string; notice?: string; exam?: ExamRow | null }) {
  const { subject } = data
  const message = resolveNotice(notice)
  const now = new Date()
  const mastered = data.topics.filter((topic) => topic.status === 'mastered').length
  const topicName = new Map(data.topics.map((topic) => [topic.id, topic.name]))
  const dueCount = data.revisions.filter((item) => isDue(item, now)).length
  const summary = [
    data.topics.length ? `${mastered} of ${plural(data.topics.length, 'topic')} mastered` : null,
    data.revisions.length ? `${plural(dueCount, 'card')} due` : null,
    data.average !== null ? `average ${data.average}% across ${plural(data.assessments.length, 'assessment')}` : null,
  ].filter(Boolean).join(' · ')
  return (
    <div className={styles.page}>
      <Link href="/academic" className={styles.subtleLink}><ArrowLeft size={14} aria-hidden="true" /> <PageName classic="Academic" /></Link>
      <header className={styles.hero}>
        <div>
          <p className={styles.kicker}><SubjectDot color={subject.color} /> Subject</p>
          <h1>{subject.name}</h1>
          {summary ? <p className={styles.heroCopy}>{summary}</p> : null}
        </div>
      </header>

      {message ? <p className={message.tone === 'error' ? styles.errorNotice : styles.notice} role={message.tone === 'error' ? 'alert' : 'status'}>{message.text}</p> : null}
      {data.hasLoadError ? <p className={styles.errorNotice} role="alert">Part of this subject could not be loaded. Refresh to try again.</p> : null}

      <SubjectTasks data={data} timeZone={timeZone} now={now} />
      <SubjectExams data={data} today={today} />

      {data.revisions.length ? (
        <section className={styles.panel} id="revision" aria-labelledby="revision-heading">
          <div className={styles.sectionHeader}><h2 id="revision-heading">Revision cards <span className={styles.count}>{dueCount} due</span></h2></div>
          <ul className={styles.itemList}>
            {data.revisions.map((item) => (
              <li key={item.id} className={styles.checkItem}>
                <span className={styles.itemTitle}>{item.title}
                  <span className={styles.itemMeta}>{[item.topic_id ? topicName.get(item.topic_id) : null, item.status === 'active' ? nextReviewLabel(item.next_review_at, now, timeZone) : item.status === 'mastered' ? 'Mastered' : 'Paused', item.status === 'active' && item.next_review_at ? `every ${plural(item.interval_days, 'day')}` : null].filter(Boolean).join(' · ')}</span>
                </span>
                <span className={styles.actions}>
                  {isDue(item, now) ? <ReviewButtons itemId={item.id} /> : null}
                  <form action={setRevisionStatusAction}>
                    <Hidden subjectId={subject.id} />
                    <input type="hidden" name="itemId" value={item.id} />
                    <input type="hidden" name="status" value={item.status === 'active' ? 'suspended' : 'active'} />
                    <SubmitButton variant="outline" size="sm" pendingLabel="…">{item.status === 'active' ? 'Pause' : 'Resume'}</SubmitButton>
                  </form>
                  <form action={deleteRevisionAction}>
                    <Hidden subjectId={subject.id} />
                    <input type="hidden" name="itemId" value={item.id} />
                    <IconSubmitButton label={`Delete card “${item.title}”`}><Trash2 size={14} aria-hidden="true" /></IconSubmitButton>
                  </form>
                </span>
              </li>
            ))}
          </ul>
          <AddCardForm subjectId={subject.id} topics={data.topics} />
        </section>
      ) : null}

      <SubjectNotes data={data} timeZone={timeZone} />

      {data.assessments.length || exam ? (
        <section className={styles.panel} id="assessments" aria-labelledby="assessments-heading">
          <div className={styles.sectionHeader}><h2 id="assessments-heading">Marks {data.average === null ? null : <span className={styles.count}>average {data.average}%</span>}</h2></div>
          {data.assessments.length ? (
            <ul className={styles.itemList}>
              {data.assessments.map((item) => (
                <li key={item.id} className={styles.checkItem}>
                  <span className={styles.statusBadge}>{scorePercent(item.score, item.max_score)}%</span>
                  <span className={styles.itemTitle}>{item.title}<span className={styles.itemMeta}>{[dateLabel(item.assessed_on), `${item.score} / ${item.max_score}`, item.question_count ? plural(item.question_count, 'question') : null, item.notes].filter(Boolean).join(' · ')}</span></span>
                  <form action={deleteAssessmentAction}>
                    <Hidden subjectId={subject.id} />
                    <input type="hidden" name="assessmentId" value={item.id} />
                    <IconSubmitButton label={`Delete assessment “${item.title}”`}><Trash2 size={14} aria-hidden="true" /></IconSubmitButton>
                  </form>
                </li>
              ))}
            </ul>
          ) : null}
          <AddAssessmentForm subjectId={subject.id} today={today} exam={exam} />
        </section>
      ) : null}

      <SubjectStudy data={data} timeZone={timeZone} />

      {data.topics.length ? (
        <section className={styles.panel} id="topics" aria-labelledby="topics-heading">
          <div className={styles.sectionHeader}><h2 id="topics-heading">Topics <span className={styles.count}>{data.topics.length}</span></h2></div>
          <Progress value={percent(mastered, data.topics.length)} aria-label="Topics mastered" />
          <ul className={styles.itemList}>
            {data.topics.map((topic) => (
              <li key={topic.id} className={styles.checkItem} data-done={topic.status === 'mastered' ? 'true' : undefined}>
                <span className={styles.itemTitle}>{topic.name}</span>
                <form action={setTopicStatusAction}>
                  <Hidden subjectId={subject.id} />
                  <input type="hidden" name="topicId" value={topic.id} />
                  <label className="sr-only" htmlFor={`topic-status-${topic.id}`}>Status of {topic.name}</label>
                  <select id={`topic-status-${topic.id}`} name="status" className={styles.nativeSelect} defaultValue={topic.status}>
                    {TOPIC_STATUSES.map((status) => <option key={status} value={status}>{TOPIC_STATUS_LABELS[status]}</option>)}
                  </select>
                  <SubmitButton variant="outline" size="sm" pendingLabel="…">Set</SubmitButton>
                </form>
                <form action={deleteTopicAction}>
                  <Hidden subjectId={subject.id} />
                  <input type="hidden" name="topicId" value={topic.id} />
                  <IconSubmitButton label={`Delete topic “${topic.name}”`}><Trash2 size={14} aria-hidden="true" /></IconSubmitButton>
                </form>
              </li>
            ))}
          </ul>
          <AddTopicForm subjectId={subject.id} />
        </section>
      ) : null}

      {data.errors.length ? (
        <section className={styles.panel} id="errors" aria-labelledby="errors-heading">
          <div className={styles.sectionHeader}><h2 id="errors-heading">Mistakes to learn from <span className={styles.count}>{data.errors.filter((item) => item.status !== 'resolved').length} open</span></h2></div>
          <ul className={styles.itemList}>
            {data.errors.map((item) => (
              <li key={item.id} className={styles.checkItem} data-done={item.status === 'resolved' ? 'true' : undefined}>
                <span className={`${styles.itemTitle} ${styles.keepLines}`}>{item.prompt}<span className={styles.itemMeta}>{[item.topic_id ? topicName.get(item.topic_id) : null, item.correction ? `Fix: ${item.correction}` : 'No correction written yet'].filter(Boolean).join(' · ')}</span></span>
                <form action={setErrorStatusAction}>
                  <Hidden subjectId={subject.id} />
                  <input type="hidden" name="itemId" value={item.id} />
                  <label className="sr-only" htmlFor={`error-status-${item.id}`}>Status</label>
                  <select id={`error-status-${item.id}`} name="status" className={styles.nativeSelect} defaultValue={item.status}>
                    {ERROR_STATUSES.map((status) => <option key={status} value={status}>{ERROR_STATUS_LABELS[status]}</option>)}
                  </select>
                  <SubmitButton variant="outline" size="sm" pendingLabel="…">Set</SubmitButton>
                </form>
                <form action={deleteErrorAction}>
                  <Hidden subjectId={subject.id} />
                  <input type="hidden" name="itemId" value={item.id} />
                  <IconSubmitButton label="Delete this mistake"><Trash2 size={14} aria-hidden="true" /></IconSubmitButton>
                </form>
              </li>
            ))}
          </ul>
          <AddMistakeForm subjectId={subject.id} topics={data.topics} />
        </section>
      ) : null}

      <AddToSubject data={data} today={today} exam={exam} />

      <section className={styles.panel} aria-labelledby="edit-heading">
        <details>
          <summary className={styles.sectionHeader}><h2 id="edit-heading">Edit subject</h2></summary>
          <form action={updateSubjectAction} className={styles.editorForm}>
            <Hidden subjectId={subject.id} />
            <div className={styles.fieldGrid}>
              <Field><FieldLabel htmlFor="edit-subject-name">Subject</FieldLabel><Input id="edit-subject-name" name="name" required maxLength={ACADEMIC_LIMITS.subject} defaultValue={subject.name} /></Field>
              <Field><FieldLabel htmlFor="edit-subject-color">Colour</FieldLabel>
                <select id="edit-subject-color" name="color" className={styles.nativeSelect} defaultValue={subject.color}>
                  {SUBJECT_COLORS.map((color) => <option key={color} value={color}>{color[0].toUpperCase() + color.slice(1)}</option>)}
                </select>
              </Field>
            </div>
            <div className={styles.editorFooter}><SubmitButton pendingLabel="Saving…">Save subject</SubmitButton></div>
          </form>
        </details>
      </section>

      <section className={styles.panel} id="delete" aria-labelledby="delete-heading">
        <div className={styles.sectionHeader}><h2 id="delete-heading">Delete subject</h2></div>
        <p className={styles.mutedNote}>Its to-dos, exams, notes and study time are kept, without a subject.</p>
        <form action={deleteSubjectAction} className={styles.inlineForm}>
          <Hidden subjectId={subject.id} />
          <label className={styles.checkLabel}><input type="checkbox" name="confirm" value="delete" required /> Delete with its topics, cards, assessments and mistakes</label>
          <SubmitButton variant="outline" size="sm" pendingLabel="Deleting…"><Trash2 size={13} aria-hidden="true" /> Delete subject</SubmitButton>
        </form>
      </section>
    </div>
  )
}
