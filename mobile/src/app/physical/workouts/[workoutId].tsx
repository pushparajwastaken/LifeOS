import type { SupabaseClient } from '@supabase/supabase-js'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useCallback } from 'react'
import { View } from 'react-native'
import { addExerciseAction, addSetAction, deleteExerciseAction, deletePhysicalEntryAction, deleteSetAction } from '@/features/physical/physical-actions'
import { PHYSICAL_LIMITS, formatNumber } from '@/features/physical/physical-domain'
import { moment } from '../../../data/clock'
import { asText } from '../../../data/form-fields'
import { loadWorkout, weightUnit } from '../../../data/physical'
import { askToDelete } from '../../../ui/ask'
import { Body, Button, Heading, Notice } from '../../../ui/controls'
import { Entry } from '../../../ui/entry'
import { Fold, Form } from '../../../ui/form'
import { Page } from '../../../ui/page'
import { useSection } from '../../../ui/use-section'

export default function WorkoutPage() {
  const router = useRouter()
  const { workoutId } = useLocalSearchParams<{ workoutId: string }>()
  const load = useCallback((client: SupabaseClient, userId: string) => loadWorkout(client, userId, workoutId), [workoutId])
  const section = useSection(load)
  const { data, busy, run } = section
  if (!data?.detail) return <Page title="Workout" section={section}>{data ? <Body>This workout is no longer here.</Body> : null}</Page>

  const { detail: { workout, exercises, hasLoadError }, timeZone } = data
  return (
    <Page title="Workout" section={section}>
      {hasLoadError ? <Notice tone="error" text="Some exercises could not be read." /> : null}
      <Heading>{workout.title}</Heading>
      <Body muted>{moment(workout.performed_at, timeZone, { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</Body>
      {workout.notes ? <Body>{workout.notes}</Body> : null}

      {exercises.map((exercise) => {
        const last = exercise.sets.at(-1)
        return (
          <View key={exercise.id} style={{ gap: 8 }}>
            <Entry title={exercise.name} detail={exercise.sets.length === 0 ? 'No sets yet' : undefined} busy={busy} deleteDetail="Its sets are deleted too. This cannot be undone."
              onDelete={() => void run(deleteExerciseAction, { workoutId, exerciseId: exercise.id })} />
            {exercise.sets.map((set) => (
              <Entry key={set.id} title={`Set ${set.set_number}`} busy={busy} onDelete={() => void run(deleteSetAction, { workoutId, setId: set.id })}
                detail={[set.reps === null ? null : `${set.reps} reps`, set.weight === null ? null : `${formatNumber(set.weight, 2)} ${set.unit}`].filter(Boolean).join(' at ')} />
            ))}
            <Fold label={`Add a set of ${exercise.name}`}>
              <Form action={addSetAction} hidden={{ workoutId, exerciseId: exercise.id }} submit="Add set" run={run} busy={busy}
                fields={[{ name: 'reps', label: 'Reps', kind: 'number', max: 5 }, { name: 'weight', label: 'Weight', kind: 'number', max: 8, value: asText(last?.weight) }, weightUnit(last?.unit ?? 'kg')]} />
            </Fold>
          </View>
        )
      })}

      <Heading>Add an exercise</Heading>
      <Form action={addExerciseAction} hidden={{ workoutId }} submit="Add exercise" run={run} busy={busy} fields={[{ name: 'name', label: 'Exercise', required: true, max: PHYSICAL_LIMITS.exerciseName, placeholder: 'Bench press, squats, plank' }]} />
      <Button plain label="Delete workout" disabled={busy} onPress={() => askToDelete(`“${workout.title}”`, () => void run(deletePhysicalEntryAction, { kind: 'workout', entryId: workoutId }).then((path) => { if (path) router.back() }),
        'Its exercises and sets are deleted too. This cannot be undone.')} />
    </Page>
  )
}
