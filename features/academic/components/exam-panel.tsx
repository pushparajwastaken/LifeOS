import Link from 'next/link'
import { Plus, Trash2 } from 'lucide-react'
import { AddPanel } from '@/components/ui/add-panel'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { plural } from '@/features/pillars/pillar-domain'
import { IconSubmitButton } from '@/features/quests/components/icon-submit-button'
import { SubmitButton } from '@/features/quests/components/submit-button'
import styles from '@/components/layout/page.module.css'
import s from '../academic.module.css'
import { scorePercent } from '../academic-domain'
import type { AssessmentRow } from '../academic-service'
import { addExamAction, chooseExamSubjectAction, deleteExamAction, skipExamResultAction, updateExamAction } from '../exam-actions'
import { EXAM_LIMITS, countdownLabel, examTimeLabel, examTimeValue } from '../exam-domain'
import type { ExamRow, getExams } from '../exam-service'

type Exams = Awaited<ReturnType<typeof getExams>>
type Subject = { id: string; name: string }
type ListedExam = ExamRow & { awaitsResult?: boolean }

const RECENT_PAST = 10
const dateLabel = (key: string) => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(`${key}T00:00:00Z`))
const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
const resultFormHref = (exam: ExamRow) => `/academic/${exam.subject_id}?exam=${exam.id}#add-assessment`

function ExamFields({ prefix, subjects, exam, subjectId }: { prefix: string; subjects: readonly Subject[]; exam?: ExamRow; subjectId?: string }) {
  return (
    <div className={styles.fieldGrid}>
      <Field className={styles.fieldWide}><FieldLabel htmlFor={`${prefix}-title`}>Exam</FieldLabel><Input id={`${prefix}-title`} name="title" required maxLength={EXAM_LIMITS.title} defaultValue={exam?.title} placeholder="Maths final" /></Field>
      <Field><FieldLabel htmlFor={`${prefix}-date`}>Date</FieldLabel><Input id={`${prefix}-date`} name="date" type="date" required defaultValue={exam?.exam_date} /></Field>
      <Field><FieldLabel htmlFor={`${prefix}-time`}>Time (optional)</FieldLabel><Input id={`${prefix}-time`} name="time" type="time" defaultValue={examTimeValue(exam?.exam_time ?? null)} /></Field>
      <Field className={styles.fieldWide}><FieldLabel htmlFor={`${prefix}-subject`}>Subject (optional)</FieldLabel>
        <select id={`${prefix}-subject`} name="subjectId" className={styles.nativeSelect} defaultValue={(exam ? exam.subject_id : subjectId) ?? ''}>
          <option value="">No subject</option>
          {subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
        </select>
      </Field>
      <Field className={styles.fieldWide}><FieldLabel htmlFor={`${prefix}-notes`}>Notes (optional)</FieldLabel><Textarea id={`${prefix}-notes`} name="notes" maxLength={EXAM_LIMITS.notes} rows={2} defaultValue={exam?.notes ?? ''} /></Field>
    </div>
  )
}

/** Below a finished exam: record its result, or say that there is none. */
function ResultPrompt({ exam, subjects }: { exam: ExamRow; subjects: readonly Subject[] }) {
  return (
    <div className={`${styles.actions} ${s.examResult}`}>
      {exam.subject_id ? (
        <Link href={resultFormHref(exam)} className={styles.subtleLink} aria-label={`Add the result of ${exam.title}`}>Add the result</Link>
      ) : subjects.length ? (
        <form action={chooseExamSubjectAction} className={styles.actions}>
          <input type="hidden" name="examId" value={exam.id} />
          <label className="sr-only" htmlFor={`exam-result-subject-${exam.id}`}>Subject of {exam.title}</label>
          <select id={`exam-result-subject-${exam.id}`} name="subjectId" required className={`${styles.nativeSelect} ${s.resultSubject}`} defaultValue="">
            <option value="" disabled>Choose its subject</option>
            {subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
          </select>
          <SubmitButton size="sm" variant="outline" pendingLabel="Opening…" ariaLabel={`Add the result of ${exam.title}`}>Add the result</SubmitButton>
        </form>
      ) : <p className={styles.mutedNote}>To add the result, first add a subject below.</p>}
      <form action={skipExamResultAction}>
        <input type="hidden" name="examId" value={exam.id} />
        <SubmitButton size="sm" variant="ghost" pendingLabel="Saving…" ariaLabel={`No result for ${exam.title}`}>No result</SubmitButton>
      </form>
    </div>
  )
}

function ExamItem({ exam, badge, subjects, result, editing }: { exam: ListedExam; badge: string; subjects: readonly Subject[]; result?: AssessmentRow; editing: boolean }) {
  const subject = subjects.find((item) => item.id === exam.subject_id)
  const outcome = result ? `Result ${result.score} / ${result.max_score}` : exam.assessment_id ? 'Result saved' : exam.result_skipped ? 'No result' : null
  return (
    <li className={`${styles.checkItem} ${s.examItem}`} id={`exam-${exam.id}`}>
      <span className={styles.statusBadge}>{badge}</span>
      <details open={editing || undefined}>
        <summary className={styles.itemTitle}>
          {exam.title}
          <span className={styles.itemMeta}>{[dateLabel(exam.exam_date), exam.exam_time ? examTimeLabel(exam.exam_time) : null, subject?.name, outcome].filter(Boolean).join(' · ')}</span>
        </summary>
        {result ? <Link href={`/academic/${result.subject_id}#assessments`} className={styles.subtleLink}>See the result</Link> : null}
        {exam.result_skipped && exam.subject_id ? <Link href={resultFormHref(exam)} className={styles.subtleLink}>Add the result after all</Link> : null}
        <form action={updateExamAction} className={`${styles.editorForm} ${s.examForm}`}>
          <input type="hidden" name="examId" value={exam.id} />
          <ExamFields prefix={`exam-${exam.id}`} subjects={subjects} exam={exam} />
          <div className={styles.editorFooter}><SubmitButton pendingLabel="Saving…">Save exam</SubmitButton></div>
        </form>
      </details>
      <form action={deleteExamAction}>
        <input type="hidden" name="examId" value={exam.id} />
        <IconSubmitButton label={`Delete exam “${exam.title}”`}><Trash2 size={14} aria-hidden="true" /></IconSubmitButton>
      </form>
      {exam.awaitsResult ? <ResultPrompt exam={exam} subjects={subjects} /> : null}
    </li>
  )
}

type ExamPanelProps = {
  exams: Exams
  subjects: readonly Subject[]
  assessments: readonly AssessmentRow[]
  today: string
  addOpen: boolean
  /** The exam whose last edit failed; its form opens again. */
  editingId?: string
  /** The subject a new exam starts with. */
  newSubjectId?: string
}

export function ExamPanel({ exams, subjects, assessments, today, addOpen, editingId, newSubjectId }: ExamPanelProps) {
  const results = new Map(assessments.map((item) => [item.id, item]))
  const pastItem = (exam: Exams['past'][number]) => {
    const result = exam.assessment_id ? results.get(exam.assessment_id) : undefined
    return <ExamItem key={exam.id} exam={exam} badge={result ? `${scorePercent(result.score, result.max_score)}%` : 'Past'} subjects={subjects} result={result} editing={exam.id === editingId} />
  }
  const older = exams.past.slice(RECENT_PAST)
  return (
    <section className={styles.panel} id="exams" aria-labelledby="exams-heading">
      <div className={styles.sectionHeader}><h2 id="exams-heading">Exams {exams.upcoming.length ? <span className={styles.count}>{exams.upcoming.length} upcoming</span> : null}</h2></div>
      {exams.upcoming.length ? (
        <ul className={styles.itemList} aria-label="Upcoming exams">
          {exams.upcoming.map((exam) => <ExamItem key={exam.id} exam={exam} badge={sentence(countdownLabel(exam.exam_date, today))} subjects={subjects} editing={exam.id === editingId} />)}
        </ul>
      ) : exams.hasLoadError ? null : <p className={styles.mutedNote}>No upcoming exams. Add one and Home counts down the days.</p>}
      {exams.past.length ? (
        <>
          <h3 className={styles.subheading}>Past exams</h3>
          <ul className={styles.itemList} aria-label="Past exams">{exams.past.slice(0, RECENT_PAST).map(pastItem)}</ul>
          {older.length ? (
            <details open={older.some((exam) => exam.id === editingId) || undefined}>
              <summary className={styles.itemMeta}>{plural(older.length, 'older exam')}</summary>
              <ul className={styles.itemList} aria-label="Older exams">{older.map(pastItem)}</ul>
            </details>
          ) : null}
        </>
      ) : null}
      <div className={s.examAdd}>
        <AddPanel label="Add exam" open={addOpen}>
          <form action={addExamAction} className={styles.editorForm}>
            <ExamFields prefix="new-exam" subjects={subjects} subjectId={newSubjectId} />
            <div className={styles.editorFooter}><SubmitButton pendingLabel="Adding…"><Plus size={15} aria-hidden="true" /> Add exam</SubmitButton></div>
          </form>
        </AddPanel>
      </div>
    </section>
  )
}
