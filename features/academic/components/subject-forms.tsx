// The add forms of a subject's page. Each is shown with its section, or folded under "Add to this subject"
// while that section is still empty.
import { Plus } from 'lucide-react'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { SubmitButton } from '@/features/quests/components/submit-button'
import styles from '@/components/layout/page.module.css'
import { addAssessmentAction, addErrorAction, addRevisionAction, addTopicAction } from '../academic-actions'
import { ACADEMIC_LIMITS } from '../academic-domain'
import type { TopicRow } from '../academic-service'
import type { ExamRow } from '../exam-service'
import s from '../academic.module.css'

export function Hidden({ subjectId }: { subjectId: string }) {
  return <input type="hidden" name="subjectId" value={subjectId} />
}

function TopicSelect({ id, topics }: { id: string; topics: readonly TopicRow[] }) {
  return (
    <select id={id} name="topicId" className={styles.nativeSelect} defaultValue="">
      <option value="">No topic</option>
      {topics.map((topic) => <option key={topic.id} value={topic.id}>{topic.name}</option>)}
    </select>
  )
}

export function AddTopicForm({ subjectId }: { subjectId: string }) {
  return (
    <form action={addTopicAction} className={styles.searchForm}>
      <Hidden subjectId={subjectId} />
      <label className="sr-only" htmlFor="topic-name">New topic</label>
      <Input id="topic-name" name="name" required maxLength={ACADEMIC_LIMITS.topic} placeholder="Add a topic" />
      <SubmitButton variant="outline" size="sm" pendingLabel="Adding…"><Plus size={14} aria-hidden="true" /> Add topic</SubmitButton>
    </form>
  )
}

export function AddCardForm({ subjectId, topics }: { subjectId: string; topics: readonly TopicRow[] }) {
  return (
    <form action={addRevisionAction} className={styles.searchForm}>
      <Hidden subjectId={subjectId} />
      <label className="sr-only" htmlFor="revision-title">New card</label>
      <Input id="revision-title" name="title" required maxLength={ACADEMIC_LIMITS.revision} placeholder="What is an eigenvector?" />
      {topics.length ? (
        <>
          <label className="sr-only" htmlFor="revision-topic">Topic</label>
          <TopicSelect id="revision-topic" topics={topics} />
        </>
      ) : null}
      <SubmitButton variant="outline" size="sm" pendingLabel="Adding…"><Plus size={14} aria-hidden="true" /> Add card</SubmitButton>
    </form>
  )
}

/** `exam` is a finished exam whose result is being added; it fills in the form. */
export function AddAssessmentForm({ subjectId, today, exam }: { subjectId: string; today: string; exam?: ExamRow | null }) {
  return (
    <form key={exam?.id ?? 'assessment'} action={addAssessmentAction} className={styles.editorForm} id="add-assessment">
      <Hidden subjectId={subjectId} />
      {exam ? (
        <>
          <input type="hidden" name="examId" value={exam.id} />
          <p className={s.formNote}>Adding the result of “{exam.title}”.</p>
        </>
      ) : null}
      <div className={styles.fieldGrid}>
        <Field className={styles.fieldWide}><FieldLabel htmlFor="assessment-title">Assessment</FieldLabel><Input id="assessment-title" name="title" required maxLength={ACADEMIC_LIMITS.assessment} placeholder="Midterm practice paper" defaultValue={exam?.title} /></Field>
        <Field><FieldLabel htmlFor="assessment-date">Date</FieldLabel><Input id="assessment-date" name="date" type="date" required max={today} defaultValue={exam?.exam_date ?? today} /></Field>
        <Field><FieldLabel htmlFor="assessment-questions">Questions (optional)</FieldLabel><Input id="assessment-questions" name="questions" inputMode="numeric" maxLength={5} /></Field>
        <Field><FieldLabel htmlFor="assessment-score">Score</FieldLabel><Input id="assessment-score" name="score" inputMode="decimal" required maxLength={10} /></Field>
        <Field><FieldLabel htmlFor="assessment-max">Out of</FieldLabel><Input id="assessment-max" name="maxScore" inputMode="decimal" required maxLength={10} defaultValue="100" /></Field>
        <Field className={styles.fieldWide}><FieldLabel htmlFor="assessment-notes">Notes</FieldLabel><Input id="assessment-notes" name="notes" maxLength={ACADEMIC_LIMITS.notes} /></Field>
      </div>
      <div className={styles.editorFooter}><SubmitButton pendingLabel="Saving…"><Plus size={15} aria-hidden="true" /> {exam ? 'Save result' : 'Add assessment'}</SubmitButton></div>
    </form>
  )
}

export function AddMistakeForm({ subjectId, topics }: { subjectId: string; topics: readonly TopicRow[] }) {
  return (
    <form action={addErrorAction} className={styles.editorForm}>
      <Hidden subjectId={subjectId} />
      <div className={styles.fieldGrid}>
        <Field className={styles.fieldWide}><FieldLabel htmlFor="error-prompt">What went wrong</FieldLabel><Textarea id="error-prompt" name="prompt" required maxLength={ACADEMIC_LIMITS.prompt} rows={2} /></Field>
        <Field className={styles.fieldWide}><FieldLabel htmlFor="error-correction">The correct idea (optional)</FieldLabel><Textarea id="error-correction" name="correction" maxLength={ACADEMIC_LIMITS.correction} rows={2} /></Field>
        {topics.length ? <Field><FieldLabel htmlFor="error-topic">Topic</FieldLabel><TopicSelect id="error-topic" topics={topics} /></Field> : null}
      </div>
      <div className={styles.editorFooter}><SubmitButton pendingLabel="Saving…"><Plus size={15} aria-hidden="true" /> Log mistake</SubmitButton></div>
    </form>
  )
}
