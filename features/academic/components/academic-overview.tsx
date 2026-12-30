import Link from 'next/link'
import { GraduationCap, Plus } from 'lucide-react'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { formatMinutes, percent, plural } from '@/features/pillars/pillar-domain'
import { SubmitButton } from '@/features/quests/components/submit-button'
import { resolveNotice } from '@/features/quests/quest-notices'
import { PageName } from '@/components/layout/page-name'
import styles from '@/components/layout/page.module.css'
import s from '../academic.module.css'
import { createSubjectAction } from '../academic-actions'
import { ACADEMIC_LIMITS, SUBJECT_COLORS, SUBJECT_COLOR_VALUES } from '../academic-domain'
import type { getAcademicOverview } from '../academic-service'
import type { getExams } from '../exam-service'
import { ExamPanel } from './exam-panel'
import { ReviewButtons } from './review-buttons'
import { AddPanel } from '@/components/ui/add-panel'
import { addPanelOpen } from '@/features/pillars/add-panel-open'
import { StatLine } from '@/components/ui/stat-line'

type Data = Awaited<ReturnType<typeof getAcademicOverview>>
const dateLabel = (key: string) => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' }).format(new Date(`${key}T00:00:00Z`))

export function SubjectDot({ color }: { color: keyof typeof SUBJECT_COLOR_VALUES }) {
  return <span aria-hidden="true" className={s.subjectDot} style={{ background: SUBJECT_COLOR_VALUES[color] ?? SUBJECT_COLOR_VALUES.sage }} />
}

type AcademicOverviewProps = { data: Data; exams: Awaited<ReturnType<typeof getExams>>; today: string; notice?: string; editingExamId?: string; newExamSubjectId?: string }

export function AcademicOverview({ data, exams, today, notice, editingExamId, newExamSubjectId }: AcademicOverviewProps) {
  const message = resolveNotice(notice)
  const examInvalid = notice === 'exam-invalid'
  return (
    <div className={styles.page}>
      <header className={styles.hero}>
        <div>
          <h1><PageName classic="Academic" /></h1>
          <StatLine parts={[`${data.dueCount} due for revision`, `${formatMinutes(data.minutesThisWeek)} study this week`, data.openErrorCount ? plural(data.openErrorCount, 'open mistake') : null]} />
        </div>
        <div className={styles.inlineForm}>
          <Link href="/learning" className={styles.subtleLink}>Log study time</Link>
        </div>
      </header>

      {message ? <p className={message.tone === 'error' ? styles.errorNotice : styles.notice} role={message.tone === 'error' ? 'alert' : 'status'}>{message.text}</p> : null}
      {data.hasLoadError || exams.hasLoadError ?<p className={styles.errorNotice} role="alert">Some academic records could not be loaded. Refresh to try again; nothing was changed.</p> : null}

      {data.due.length ? (
        <section className={styles.panel} id="due" aria-labelledby="due-heading">
          <div className={styles.sectionHeader}><h2 id="due-heading">Due for revision <span className={styles.count}>{data.dueCount}</span></h2></div>
          <p className={styles.mutedNote}>Try to recall each one before grading it. “Again” brings it back tomorrow; “Easy” pushes it furthest away.</p>
          <ul className={styles.itemList}>
            {data.due.map((item) => (
              <li key={item.id} className={styles.checkItem}>
                <span className={styles.itemTitle}>{item.title}<span className={styles.itemMeta}>{item.subjectName}{item.next_review_at ? '' : ' · new card'}</span></span>
                <ReviewButtons itemId={item.id} returnTo="list" />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <ExamPanel exams={exams} subjects={data.subjects} assessments={data.assessments} today={today} addOpen={(examInvalid && !editingExamId) || Boolean(newExamSubjectId)} editingId={editingExamId} newSubjectId={newExamSubjectId} />

      <section className={styles.panel} aria-labelledby="subjects-heading">
        <div className={styles.sectionHeader}><h2 id="subjects-heading">Subjects <span className={styles.count}>{data.subjects.length}</span></h2></div>
        {data.subjects.length ? (
          <ul className={styles.questList}>
            {data.subjects.map((subject) => (
              <li key={subject.id} className={styles.questRow}>
                <div>
                  <Link href={`/academic/${subject.id}`} className={s.subjectLink}><SubjectDot color={subject.color} /><h3>{subject.name}</h3></Link>
                  <div className={styles.questMeta}>
                    <span>{subject.topicCount ? `${subject.mastered} of ${plural(subject.topicCount, 'topic')} mastered` : 'No topics yet'}</span>
                    {subject.due ? <span>{plural(subject.due, 'card')} due</span> : null}
                    {subject.average !== null ? <span>Average {subject.average}%</span> : null}
                    {subject.lastAssessment ? <span>Last test {dateLabel(subject.lastAssessment.assessed_on)}</span> : null}
                    {subject.openErrors ? <span>{plural(subject.openErrors, 'open mistake')}</span> : null}
                  </div>
                  {subject.topicCount ? <Progress value={percent(subject.mastered, subject.topicCount)} aria-label={`${subject.name} topics mastered`} /> : null}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <Empty className={styles.emptyState}>
            <EmptyHeader>
              <EmptyMedia variant="icon"><GraduationCap aria-hidden="true" /></EmptyMedia>
              <EmptyTitle>No subjects yet</EmptyTitle>
              <EmptyDescription>Add a subject you are studying, then break it into topics and revision cards.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}
      </section>

      {data.recentAssessments.length ? (
        <section className={styles.panel} aria-labelledby="assessments-heading">
          <div className={styles.sectionHeader}><h2 id="assessments-heading">Recent assessments</h2></div>
          <ul className={styles.itemList}>
            {data.recentAssessments.map((item) => (
              <li key={item.id} className={styles.checkItem}>
                <span className={styles.statusBadge}>{Math.round((item.score / item.max_score) * 1000) / 10}%</span>
                <Link href={`/academic/${item.subject_id}#assessments`} className={styles.itemTitle}>{item.title}<span className={styles.itemMeta}>{item.subjectName} · {dateLabel(item.assessed_on)} · {item.score} / {item.max_score}</span></Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className={styles.panel} id="add-subject" aria-labelledby="add-subject-heading">
        <AddPanel label="Add subject" summaryId="add-subject-heading" open={!examInvalid && !editingExamId && addPanelOpen(message)}>
        <form action={createSubjectAction} className={styles.editorForm}>
          <div className={styles.fieldGrid}>
            <Field><FieldLabel htmlFor="subject-name">Subject</FieldLabel><Input id="subject-name" name="name" required maxLength={ACADEMIC_LIMITS.subject} placeholder="Linear algebra" /></Field>
            <Field><FieldLabel htmlFor="subject-color">Colour</FieldLabel>
              <select id="subject-color" name="color" className={styles.nativeSelect} defaultValue="sage">
                {SUBJECT_COLORS.map((color) => <option key={color} value={color}>{color[0].toUpperCase() + color.slice(1)}</option>)}
              </select>
            </Field>
          </div>
          <div className={styles.editorFooter}><SubmitButton pendingLabel="Adding…"><Plus size={15} aria-hidden="true" /> Add subject</SubmitButton></div>
        </form>
        </AddPanel>
      </section>
    </div>
  )
}
