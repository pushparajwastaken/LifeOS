// The parts of a subject's page that live in other modules: to-dos, exams, notes and study time. An empty part
// is not shown; its add link is then in "Add to this subject".
import Link from 'next/link'
import { Plus } from 'lucide-react'
import type { ReactNode } from 'react'
import { AddPanel } from '@/components/ui/add-panel'
import { formatDuration } from '@/features/learning/learning-domain'
import { NOTE_TYPE_LABELS } from '@/features/notes/note-domain'
import styles from '@/components/layout/page.module.css'
import type { getSubjectDetail } from '../academic-service'
import { countdownLabel, examTimeLabel } from '../exam-domain'
import type { ExamRow } from '../exam-service'
import s from '../academic.module.css'
import { AddAssessmentForm, AddCardForm, AddMistakeForm, AddTopicForm } from './subject-forms'

export type SubjectDetailData = NonNullable<Awaited<ReturnType<typeof getSubjectDetail>>>

/** Where each thing is added, with this subject already chosen. Study time has no preset subject. */
const addHref = {
  task: (subjectId: string) => `/tasks?subject=${subjectId}#add-task`,
  exam: (subjectId: string) => `/academic?subject=${subjectId}#exams`,
  note: (subjectId: string) => `/knowledge?subject=${subjectId}#create-note`,
  study: () => '/learning',
}

const dayLabel = (iso: string, timeZone: string) => new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(iso))

function Section({ id, title, count, add, children }: { id: string; title: string; count: ReactNode; add: { href: string; label: string }; children: ReactNode }) {
  return (
    <section className={styles.panel} id={id} aria-labelledby={`${id}-heading`}>
      <div className={styles.sectionHeader}>
        <h2 id={`${id}-heading`}>{title} <span className={styles.count}>{count}</span></h2>
        <Link href={add.href} className={styles.subtleLink}>{add.label}</Link>
      </div>
      {children}
    </section>
  )
}

export function SubjectTasks({ data, timeZone, now }: { data: SubjectDetailData; timeZone: string; now: Date }) {
  if (!data.tasks.length) return null
  const due = (iso: string | null) => (iso ? `${Date.parse(iso) < now.getTime() ? 'Overdue, was due' : 'Due'} ${dayLabel(iso, timeZone)}` : 'No due date')
  return (
    <Section id="to-dos" title="To-dos" count={data.tasks.length} add={{ href: addHref.task(data.subject.id), label: 'Add to-do' }}>
      <ul className={styles.itemList}>
        {data.tasks.map((task) => (
          <li key={task.id} className={styles.linkRow}>
            <Link href={`/tasks?q=${encodeURIComponent(task.title.slice(0, 100))}`} className={styles.itemTitle}>{task.title}<span className={styles.itemMeta}>{due(task.due_at)}</span></Link>
          </li>
        ))}
      </ul>
    </Section>
  )
}

export function SubjectExams({ data, today }: { data: SubjectDetailData; today: string }) {
  if (!data.exams.length) return null
  return (
    <Section id="exams" title="Exams" count={`${data.exams.length} upcoming`} add={{ href: addHref.exam(data.subject.id), label: 'Add exam' }}>
      <ul className={styles.itemList}>
        {data.exams.map((exam) => (
          <li key={exam.id} className={styles.linkRow}>
            <Link href={`/academic#exam-${exam.id}`} className={styles.itemTitle}>{exam.title}
              <span className={styles.itemMeta}>{[countdownLabel(exam.exam_date, today), dayLabel(`${exam.exam_date}T00:00:00Z`, 'UTC'), exam.exam_time ? examTimeLabel(exam.exam_time) : null].filter(Boolean).join(' · ')}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Section>
  )
}

export function SubjectNotes({ data, timeZone }: { data: SubjectDetailData; timeZone: string }) {
  if (!data.notes.length) return null
  return (
    <Section id="notes" title="Notes" count={data.noteCount} add={{ href: addHref.note(data.subject.id), label: 'Write a note' }}>
      <ul className={styles.itemList}>
        {data.notes.map((note) => (
          <li key={note.id} className={styles.linkRow}>
            <Link href={`/knowledge/${note.id}`} className={styles.itemTitle}>{note.title}<span className={styles.itemMeta}>{NOTE_TYPE_LABELS[note.note_type]} · Updated {dayLabel(note.updated_at, timeZone)}</span></Link>
          </li>
        ))}
      </ul>
      {data.noteCount > data.notes.length ? <p className={styles.mutedNote}>These are the newest {data.notes.length}. <Link href="/knowledge">See all notes</Link></p> : null}
    </Section>
  )
}

export function SubjectStudy({ data, timeZone }: { data: SubjectDetailData; timeZone: string }) {
  const { sessions, minutesThisWeek, minutesTotal } = data.study
  if (!sessions.length) return null
  return (
    <Section id="study" title="Study time" count={`${formatDuration(minutesThisWeek)} this week`} add={{ href: addHref.study(), label: 'Log study time' }}>
      <p className={styles.mutedNote}>{formatDuration(minutesTotal)} in total.</p>
      <ul className={styles.itemList} aria-label="Latest study sessions">
        {sessions.map((session) => (
          <li key={session.id} className={styles.linkRow}>
            <span className={styles.itemTitle}>{session.topic ?? 'Study session'}<span className={styles.itemMeta}>{dayLabel(session.started_at, timeZone)} · {formatDuration(session.duration_minutes)}</span></span>
          </li>
        ))}
      </ul>
    </Section>
  )
}

/** One line with everything the page has no section for yet. `exam` already opened the marks section. */
export function AddToSubject({ data, today, exam }: { data: SubjectDetailData; today: string; exam?: ExamRow | null }) {
  const { subject, topics } = data
  const links = [
    data.tasks.length ? null : { href: addHref.task(subject.id), label: 'To-do' },
    data.exams.length ? null : { href: addHref.exam(subject.id), label: 'Exam' },
    data.notes.length ? null : { href: addHref.note(subject.id), label: 'Note' },
    data.study.sessions.length ? null : { href: addHref.study(), label: 'Study time' },
  ].filter((link) => link !== null)
  // The ids are the ones the actions return to, so a notice still has a place to land.
  const panels = [
    data.revisions.length ? null : <AddPanel key="revision" id="revision" label="Revision card"><AddCardForm subjectId={subject.id} topics={topics} /></AddPanel>,
    data.assessments.length || exam ? null : <AddPanel key="assessments" id="assessments" label="Mark"><AddAssessmentForm subjectId={subject.id} today={today} /></AddPanel>,
    topics.length ? null : <AddPanel key="topics" id="topics" label="Topic"><AddTopicForm subjectId={subject.id} /></AddPanel>,
    data.errors.length ? null : <AddPanel key="errors" id="errors" label="Mistake"><AddMistakeForm subjectId={subject.id} topics={topics} /></AddPanel>,
  ].filter((panel) => panel !== null)
  if (!links.length && !panels.length) return null
  return (
    <section className={styles.panel} aria-labelledby="add-heading">
      <div className={styles.sectionHeader}><h2 id="add-heading">Add to this subject</h2></div>
      <div className={s.addLine}>
        {links.map((link) => <Link key={link.label} href={link.href} className={`press ${s.addLink}`}><Plus size={18} strokeWidth={2.5} aria-hidden="true" /> {link.label}</Link>)}
        {panels}
      </div>
    </section>
  )
}
