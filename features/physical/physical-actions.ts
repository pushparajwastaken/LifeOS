'use server'

import { actionSession, field, finisher, localClock, pastInstant, requireId, type ActionSession, type Finish } from '@/features/pillars/pillar-actions-kit'
import { PHYSICAL_LIMITS, bodyInputSchema, measurementsFor, exerciseInputSchema, runInputSchema, setInputSchema, sleepInputSchema, workoutInputSchema } from './physical-domain'

const HOME = '/physical'

const finish: Finish = finisher(HOME)

/** The entry's local date and time as an instant, or a redirect when it is in the future. */
async function loggedAt(session: ActionSession, entry: { date: string; time: string }): Promise<string> {
  const { timeZone } = await localClock(session, HOME, '#log')
  const at = pastInstant(entry.date, entry.time, timeZone)
  if (!at) finish(HOME, 'physical-future', '#log')
  return at
}

export async function logWorkoutAction(formData: FormData): Promise<void> {
  const parsed = workoutInputSchema.safeParse({ title: field(formData, 'title') || (formData.get('restDay') === 'on' ? 'Rest day' : ''), date: field(formData, 'date'), time: field(formData, 'time'), restDay: formData.get('restDay') === 'on', notes: field(formData, 'notes') })
  if (!parsed.success) finish(HOME, 'physical-invalid', '#log')
  const { supabase, userId } = await actionSession()
  const performedAt = await loggedAt({ supabase, userId }, parsed.data)
  const { data, error } = await supabase.from('workouts').insert({ user_id: userId, title: parsed.data.title, performed_at: performedAt, rest_day: parsed.data.restDay, notes: parsed.data.notes }).select('id').single()
  if (error || !data) finish(HOME, 'save-failed')
  if (parsed.data.restDay) finish(HOME, 'rest-day-logged')
  finish(`${HOME}/workouts/${data.id}`, 'workout-logged')
}

async function ownedWorkout(formData: FormData) {
  const workoutId = requireId(formData, 'workoutId', HOME)
  const context = await actionSession()
  const { data } = await context.supabase.from('workouts').select('id').eq('id', workoutId).eq('user_id', context.userId).maybeSingle()
  if (!data) finish(HOME, 'record-not-found')
  return { ...context, workoutId: data.id as string, path: `${HOME}/workouts/${data.id}` }
}

export async function addExerciseAction(formData: FormData): Promise<void> {
  const { supabase, userId, workoutId, path } = await ownedWorkout(formData)
  const parsed = exerciseInputSchema.safeParse({ name: field(formData, 'name') })
  if (!parsed.success) finish(path, 'exercise-invalid')
  const { count } = await supabase.from('exercises').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('workout_id', workoutId)
  const { error } = await supabase.from('exercises').insert({ user_id: userId, workout_id: workoutId, name: parsed.data.name, order_index: count ?? 0 })
  finish(path, error ? 'save-failed' : 'exercise-added')
}

export async function deleteExerciseAction(formData: FormData): Promise<void> {
  const { supabase, userId, workoutId, path } = await ownedWorkout(formData)
  const exerciseId = requireId(formData, 'exerciseId', path)
  const { data, error } = await supabase.from('exercises').delete().eq('id', exerciseId).eq('workout_id', workoutId).eq('user_id', userId).select('id').maybeSingle()
  finish(path, error ? 'save-failed' : data ? 'exercise-deleted' : 'record-not-found')
}

export async function addSetAction(formData: FormData): Promise<void> {
  const { supabase, userId, workoutId, path } = await ownedWorkout(formData)
  const exerciseId = requireId(formData, 'exerciseId', path)
  const { data: exercise } = await supabase.from('exercises').select('id').eq('id', exerciseId).eq('workout_id', workoutId).eq('user_id', userId).maybeSingle()
  if (!exercise) finish(path, 'record-not-found')
  const parsed = setInputSchema.safeParse({ reps: field(formData, 'reps'), weight: field(formData, 'weight'), unit: field(formData, 'unit') || 'kg' })
  if (!parsed.success) finish(path, 'set-invalid')
  const { data: last } = await supabase.from('exercise_sets').select('set_number').eq('user_id', userId).eq('exercise_id', exercise.id).order('set_number', { ascending: false }).limit(1).maybeSingle()
  const next = ((last as { set_number: number } | null)?.set_number ?? 0) + 1
  if (next > PHYSICAL_LIMITS.maxSets) finish(path, 'set-limit')
  const { error } = await supabase.from('exercise_sets').insert({ user_id: userId, exercise_id: exercise.id, set_number: next, reps: parsed.data.reps, weight: parsed.data.weight, unit: parsed.data.unit })
  finish(path, error ? 'save-failed' : 'set-added')
}

export async function deleteSetAction(formData: FormData): Promise<void> {
  const { supabase, userId, workoutId, path } = await ownedWorkout(formData)
  const setId = requireId(formData, 'setId', path)
  // The set must belong to an exercise of this workout.
  const { data: set } = await supabase.from('exercise_sets').select('id,exercise_id').eq('id', setId).eq('user_id', userId).maybeSingle()
  const { data: exercise } = set ? await supabase.from('exercises').select('id').eq('id', set.exercise_id).eq('workout_id', workoutId).eq('user_id', userId).maybeSingle() : { data: null }
  if (!set || !exercise) finish(path, 'record-not-found')
  const { error } = await supabase.from('exercise_sets').delete().eq('id', set.id).eq('user_id', userId)
  finish(path, error ? 'save-failed' : 'set-deleted')
}

export async function logRunAction(formData: FormData): Promise<void> {
  const parsed = runInputSchema.safeParse({ date: field(formData, 'date'), time: field(formData, 'time'), distance: field(formData, 'distance'), unit: field(formData, 'unit') || 'km', duration: field(formData, 'duration'), notes: field(formData, 'notes') })
  if (!parsed.success) finish(HOME, 'run-invalid', '#log')
  const { supabase, userId } = await actionSession()
  const startedAt = await loggedAt({ supabase, userId }, parsed.data)
  const { error } = await supabase.from('running_sessions').insert({ user_id: userId, started_at: startedAt, distance: parsed.data.distance, distance_unit: parsed.data.unit, duration_seconds: parsed.data.duration, notes: parsed.data.notes })
  finish(HOME, error ? 'save-failed' : 'run-logged')
}

export async function logBodyAction(formData: FormData): Promise<void> {
  const parsed = bodyInputSchema.safeParse({ date: field(formData, 'date'), time: field(formData, 'time'), weight: field(formData, 'weight'), unit: field(formData, 'unit') || 'kg', waist: field(formData, 'waist'), chest: field(formData, 'chest'), hips: field(formData, 'hips'), body_fat: field(formData, 'body_fat'), notes: field(formData, 'notes') })
  if (!parsed.success) finish(HOME, 'body-invalid', '#log')
  const { supabase, userId } = await actionSession()
  const measuredAt = await loggedAt({ supabase, userId }, parsed.data)
  const { error } = await supabase.from('body_metrics').insert({ user_id: userId, measured_at: measuredAt, weight: parsed.data.weight, weight_unit: parsed.data.unit, measurements: measurementsFor(parsed.data), notes: parsed.data.notes })
  finish(HOME, error ? 'save-failed' : 'body-logged')
}

/** One sleep entry per night: logging the same night again replaces it. */
export async function logSleepAction(formData: FormData): Promise<void> {
  const parsed = sleepInputSchema.safeParse({ date: field(formData, 'date'), hours: field(formData, 'hours'), minutes: field(formData, 'minutes'), recovery: field(formData, 'recovery'), notes: field(formData, 'notes') })
  if (!parsed.success) finish(HOME, 'sleep-invalid', '#log')
  const { supabase, userId } = await actionSession()
  const { today } = await localClock({ supabase, userId }, HOME, '#log')
  if (parsed.data.date > today) finish(HOME, 'physical-future', '#log')
  const { error } = await supabase.from('sleep_logs').upsert({ user_id: userId, sleep_date: parsed.data.date, duration_minutes: parsed.data.hours * 60 + parsed.data.minutes, recovery_score: parsed.data.recovery, notes: parsed.data.notes }, { onConflict: 'user_id,sleep_date' })
  finish(HOME, error ? 'save-failed' : 'sleep-logged')
}

const DELETABLE = { workout: 'workouts', run: 'running_sessions', body: 'body_metrics', sleep: 'sleep_logs' } as const

export async function deletePhysicalEntryAction(formData: FormData): Promise<void> {
  const kind = field(formData, 'kind') as keyof typeof DELETABLE
  const entryId = requireId(formData, 'entryId', HOME)
  if (!Object.hasOwn(DELETABLE, kind)) finish(HOME, 'record-not-found')
  const { supabase, userId } = await actionSession()
  const { data, error } = await supabase.from(DELETABLE[kind]).delete().eq('id', entryId).eq('user_id', userId).select('id').maybeSingle()
  finish(HOME, error ? 'save-failed' : data ? 'physical-deleted' : 'record-not-found')
}
