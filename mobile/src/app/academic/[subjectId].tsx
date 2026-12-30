import type { SupabaseClient } from '@supabase/supabase-js'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useCallback } from 'react'
import { View } from 'react-native'
import {
  addAssessmentAction, addErrorAction, addRevisionAction, addTopicAction, deleteAssessmentAction, deleteErrorAction, deleteRevisionAction, deleteSubjectAction, deleteTopicAction,
  setErrorStatusAction, setRevisionStatusAction, setTopicStatusAction, updateSubjectAction,
} from '@/features/academic/academic-actions'
import { ERROR_STATUSES, ERROR_STATUS_LABELS, TOPIC_STATUSES, TOPIC_STATUS_LABELS, isDue, scorePercent } from '@/features/academic/academic-domain'
import { percent, plural } from '@/features/pillars/pillar-domain'
import { assessmentFields, cardFields, cardState, loadSubject, mistakeFields, subjectFields, topicFields } from '../../data/academic'
import { optionsFrom, readableDate } from '../../data/form-fields'
import { askToDelete } from '../../ui/ask'
import { Body, Button, Choices, Heading, Notice, ProgressBar } from '../../ui/controls'
import { Entry } from '../../ui/entry'
import { Fold, Form } from '../../ui/form'
import { Page } from '../../ui/page'
import { ReviewButtons } from '../../ui/review-buttons'
import { useSection } from '../../ui/use-section'

export default function SubjectPage() {
  const router = useRouter()
  const { subjectId } = useLocalSearchParams<{ subjectId: string }>()
  const load = useCallback((client: SupabaseClient, userId: string) => loadSubject(client, userId, subjectId), [subjectId])
  const section = useSection(load)
  const { data, busy, run } = section
  if (!data?.detail) return <Page title="Subject" section={section}>{data ? <Body>This subject is no longer here.</Body> : null}</Page>

  const { detail: { subject, topics, revisions, assessments, average, errors, hasLoadError }, today, timeZone } = data
  const now = new Date()
  const mastered = topics.filter(({ status }) => status === 'mastered').length
  const topicName = new Map(topics.map(({ id, name }) => [id, name]))
  const form = { hidden: { subjectId }, run, busy }
  return (
    <Page title="Subject" section={section}>
      {hasLoadError ? <Notice tone="error" text="Part of this subject could not be read." /> : null}
      <Heading>{subject.name}</Heading>

      <Heading>Topics</Heading>
      {topics.length ? <ProgressBar label={`${mastered} of ${plural(topics.length, 'topic')} mastered`} percent={percent(mastered, topics.length) ?? 0} /> : null}
      <Fold label="Add a topic"><Form fields={topicFields} action={addTopicAction} submit="Add topic" {...form} /></Fold>
      <View>
        {topics.map((topic) => (
          <Entry key={topic.id} title={topic.name} detail={TOPIC_STATUS_LABELS[topic.status]} busy={busy} onDelete={() => void run(deleteTopicAction, { subjectId, topicId: topic.id })}>
            <Choices label="Status" options={optionsFrom(TOPIC_STATUSES, TOPIC_STATUS_LABELS)} value={[topic.status]} onChange={([status]) => { if (!busy && status !== topic.status) void run(setTopicStatusAction, { subjectId, topicId: topic.id, status }) }} />
          </Entry>
        ))}
      </View>

      <Heading>Revision cards</Heading>
      <Fold label="Add a card"><Form fields={cardFields(topics)} action={addRevisionAction} submit="Add card" {...form} /></Fold>
      {revisions.map((card) => (
        <View key={card.id} style={{ gap: 4 }}>
          <Entry title={card.title} busy={busy} onDelete={() => void run(deleteRevisionAction, { subjectId, itemId: card.id })}
            detail={[cardState(card, now, timeZone), card.topic_id ? topicName.get(card.topic_id) : null].filter(Boolean).join(', ')}>
            <Button plain label={card.status === 'active' ? 'Pause' : 'Resume'} hint={card.title} disabled={busy} onPress={() => void run(setRevisionStatusAction, { subjectId, itemId: card.id, status: card.status === 'active' ? 'suspended' : 'active' })} />
          </Entry>
          {isDue(card, now) ? <ReviewButtons itemId={card.id} title={card.title} busy={busy} run={run} /> : null}
        </View>
      ))}

      <Heading>Tests and quizzes</Heading>
      {average === null ? null : <Body muted>Average {average}%</Body>}
      <Fold label="Add a test"><Form fields={assessmentFields(today)} action={addAssessmentAction} submit="Add test" {...form} /></Fold>
      <View>
        {assessments.map((item) => (
          <Entry key={item.id} title={`${item.title}, ${scorePercent(item.score, item.max_score)}%`} busy={busy} onDelete={() => void run(deleteAssessmentAction, { subjectId, assessmentId: item.id })}
            detail={[readableDate(item.assessed_on), `${item.score} of ${item.max_score}`, item.question_count ? plural(item.question_count, 'question') : null, item.notes].filter(Boolean).join(', ')} />
        ))}
      </View>

      <Heading>Mistakes to learn from</Heading>
      <Fold label="Log a mistake"><Form fields={mistakeFields(topics)} action={addErrorAction} submit="Log mistake" {...form} /></Fold>
      <View>
        {errors.map((item) => (
          <Entry key={item.id} title={item.prompt} busy={busy} onDelete={() => void run(deleteErrorAction, { subjectId, itemId: item.id })}
            detail={[ERROR_STATUS_LABELS[item.status], item.topic_id ? topicName.get(item.topic_id) : null, item.correction ? `fix: ${item.correction}` : null].filter(Boolean).join(', ')}>
            <Choices label="Status" options={optionsFrom(ERROR_STATUSES, ERROR_STATUS_LABELS)} value={[item.status]} onChange={([status]) => { if (!busy && status !== item.status) void run(setErrorStatusAction, { subjectId, itemId: item.id, status }) }} />
          </Entry>
        ))}
      </View>

      <Fold label="Edit subject"><Form fields={subjectFields(subject)} action={updateSubjectAction} submit="Save subject" {...form} /></Fold>
      <Button plain label="Delete subject" disabled={busy} onPress={() => askToDelete(`“${subject.name}”`, () => void run(deleteSubjectAction, { subjectId, confirm: 'delete' }).then((path) => { if (path === '/academic') router.back() }),
        'Its topics, cards, tests and mistakes are deleted too. This cannot be undone.')} />
    </Page>
  )
}
