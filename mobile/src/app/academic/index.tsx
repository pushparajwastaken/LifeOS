import { useRouter } from 'expo-router'
import { View } from 'react-native'
import { createSubjectAction } from '@/features/academic/academic-actions'
import { scorePercent } from '@/features/academic/academic-domain'
import { formatMinutes, percent, plural } from '@/features/pillars/pillar-domain'
import { SUBJECT_HEX, loadAcademic, subjectFields } from '../../data/academic'
import { readableDate } from '../../data/form-fields'
import { Body, Heading, LinkRow, Notice, ProgressBar } from '../../ui/controls'
import { Entry } from '../../ui/entry'
import { Fold, Form } from '../../ui/form'
import { Page } from '../../ui/page'
import { ReviewButtons } from '../../ui/review-buttons'
import { useSection } from '../../ui/use-section'

export default function Academic() {
  const router = useRouter()
  const section = useSection(loadAcademic)
  const { data, busy, run } = section
  if (!data) return <Page title="Academic" section={section}>{null}</Page>

  const { subjects, due, dueCount, recentAssessments } = data
  const open = (subjectId: string) => router.push({ pathname: '/academic/[subjectId]', params: { subjectId } })
  return (
    <Page title="Academic" section={section}>
      {data.hasLoadError ? <Notice tone="error" text="Some academic records could not be read." /> : null}
      <Body>{dueCount} due for revision, {formatMinutes(data.minutesThisWeek)} of study this week, {plural(data.openErrorCount, 'open mistake')}</Body>

      {due.length ? <Heading>Due for revision</Heading> : null}
      {due.length ? <Body muted>Recall each one before grading it. Again brings it back tomorrow.</Body> : null}
      {due.map((card) => (
        <View key={card.id} style={{ gap: 4 }}>
          <Entry title={card.title} detail={card.next_review_at ? card.subjectName : `${card.subjectName}, new card`} />
          <ReviewButtons itemId={card.id} title={card.title} busy={busy} run={run} />
        </View>
      ))}
      {dueCount > due.length ? <Body muted>{dueCount - due.length} more after these.</Body> : null}

      <Heading>Subjects</Heading>
      <Fold plain={false} label="Add subject">
        <Form fields={subjectFields()} action={createSubjectAction} submit="Add subject" run={run} busy={busy} onSaved={(path) => { const id = /^\/academic\/([\w-]+)/.exec(path)?.[1]; if (id) open(id) }} />
      </Fold>
      {subjects.length === 0 ? <Body muted>No subjects yet.</Body> : null}
      <View>
        {subjects.map((subject) => (
          <View key={subject.id}>
            <Entry title={subject.name} color={SUBJECT_HEX[subject.color]} onPress={() => open(subject.id)}
              detail={[subject.topicCount ? `${subject.mastered} of ${plural(subject.topicCount, 'topic')} mastered` : 'no topics yet', subject.due ? `${plural(subject.due, 'card')} due` : null,
                subject.average === null ? null : `average ${subject.average}%`, subject.openErrors ? plural(subject.openErrors, 'open mistake') : null].filter(Boolean).join(', ')} />
            {subject.topicCount ? <ProgressBar label={`${subject.name} topics mastered`} percent={percent(subject.mastered, subject.topicCount) ?? 0} /> : null}
          </View>
        ))}
      </View>

      {recentAssessments.length ? <Heading>Recent tests</Heading> : null}
      <View>
        {recentAssessments.map((item) => <Entry key={item.id} title={`${item.title}, ${scorePercent(item.score, item.max_score)}%`} detail={`${item.subjectName}, ${readableDate(item.assessed_on)}`} onPress={() => open(item.subject_id)} />)}
      </View>
      <LinkRow title="Log study time" detail="Learning log" onPress={() => router.push('/learning')} />
    </Page>
  )
}
