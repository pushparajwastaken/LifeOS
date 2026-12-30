import type { SupabaseClient } from '@supabase/supabase-js'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useCallback } from 'react'
import { View } from 'react-native'
import {
  addGoalMilestoneAction, addProgressAction, deleteGoalAction, deleteGoalMilestoneAction, deleteProgressAction, setGoalStatusAction, toggleGoalMilestoneAction, updateGoalAction,
} from '@/features/goals/goal-actions'
import { GOAL_LIMITS, GOAL_PILLAR_LABELS, GOAL_STATUS_LABELS, formatGoalValue, type GoalPillar } from '@/features/goals/goal-domain'
import { readableDate } from '../../data/form-fields'
import { GOAL_MOVES, goalFields, goalPeriodText, goalProgressText, loadGoal } from '../../data/goals'
import { askToDelete } from '../../ui/ask'
import { Body, Button, Heading, Notice, ProgressBar } from '../../ui/controls'
import { Fold, Form } from '../../ui/form'
import { Page } from '../../ui/page'
import { TaskLine } from '../../ui/task-line'
import { useSection } from '../../ui/use-section'

export default function GoalPage() {
  const router = useRouter()
  const { goalId } = useLocalSearchParams<{ goalId: string }>()
  const load = useCallback((client: SupabaseClient, userId: string) => loadGoal(client, userId, goalId), [goalId])
  const section = useSection(load)
  const { data, busy, run } = section
  if (!data?.detail) return <Page title="Goal" section={section}>{data ? <Body>This goal is no longer here.</Body> : null}</Page>

  const { detail: { goal, entries, milestones, progress, hasLoadError }, today, timeZone } = data
  const day = (iso: string) => new Intl.DateTimeFormat('en-US', { timeZone, month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(iso))

  return (
    <Page title="Goal" section={section}>
      {hasLoadError ? <Notice tone="error" text="Some readings or milestones could not be read." /> : null}
      <Heading>{goal.title}</Heading>
      <Body muted>{GOAL_PILLAR_LABELS[goal.pillar as GoalPillar] ?? goal.pillar}, {GOAL_STATUS_LABELS[goal.status].toLowerCase()}. {goalPeriodText(goal, today)}</Body>
      {goal.description ? <Body>{goal.description}</Body> : null}
      <Body>{goalProgressText({ progress, unit: goal.unit })}</Body>
      {progress.kind !== 'none' ? <ProgressBar label="Goal progress" percent={progress.percent} /> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {GOAL_MOVES[goal.status].map(({ intent, label }) => <Button key={intent} plain label={label} disabled={busy} onPress={() => void run(setGoalStatusAction, { goalId, intent })} />)}
      </View>

      {goal.target_value !== null ? (
        <View style={{ gap: 12 }}>
          <Heading>Readings</Heading>
          <Fold label="Log where you stand">
            <Form action={addProgressAction} hidden={{ goalId }} submit="Log reading" run={run} busy={busy} fields={[
              { name: 'value', label: `Current total${goal.unit ? ` (${goal.unit})` : ''}`, kind: 'number', required: true, max: 14, hint: 'Your total so far, not the amount added.' },
              { name: 'date', label: 'Date', kind: 'date', required: true, value: today },
              { name: 'note', label: 'Note (optional)', max: GOAL_LIMITS.note },
            ]} />
          </Fold>
          {entries.length === 0 ? <Body muted>No readings yet.</Body> : null}
          {entries.map(({ id, value, note, recorded_at: at }) => (
            <View key={id} style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <View style={{ flex: 1 }}><Body>{formatGoalValue(value, goal.unit)}, {day(at)}{note ? `\n${note}` : ''}</Body></View>
              <Button plain label="Delete" hint={`reading from ${day(at)}`} disabled={busy} onPress={() => askToDelete(`the reading from ${day(at)}`, () => void run(deleteProgressAction, { goalId, entryId: id }))} />
            </View>
          ))}
        </View>
      ) : null}

      <View style={{ gap: 12 }}>
        <Heading>Milestones</Heading>
        {milestones.map(({ id, title, due_on: due, completed_at: reached }) => (
          <TaskLine key={id} title={title} detail={[due ? `Target ${readableDate(due)}` : null, reached ? `Reached ${day(reached)}` : null].filter(Boolean).join(', ')} checked={Boolean(reached)} busy={busy}
            onCheck={() => void run(toggleGoalMilestoneAction, { goalId, milestoneId: id, done: reached ? 'false' : 'true' })}
            onDelete={() => askToDelete(`“${title}”`, () => void run(deleteGoalMilestoneAction, { goalId, milestoneId: id }))} />
        ))}
        {milestones.length === 0 ? <Body muted>No milestones yet.</Body> : null}
        <Fold label="Add a milestone">
          <Form action={addGoalMilestoneAction} hidden={{ goalId }} submit="Add milestone" run={run} busy={busy}
            fields={[{ name: 'title', label: 'Milestone', required: true, max: GOAL_LIMITS.title }, { name: 'dueOn', label: 'Target date', kind: 'date' }]} />
        </Fold>
      </View>

      <Fold label="Edit goal"><Form key={goal.id} fields={goalFields(today, goal)} hidden={{ goalId }} action={updateGoalAction} submit="Save goal" run={run} busy={busy} /></Fold>
      <Button plain label="Delete goal" disabled={busy} onPress={() => askToDelete(`“${goal.title}”`, () => void run(deleteGoalAction, { goalId, confirm: 'delete' }).then((path) => { if (path) router.back() }),
        'This also deletes its readings and milestones. It cannot be undone. To keep the history, choose “Let it go” instead.')} />
    </Page>
  )
}
