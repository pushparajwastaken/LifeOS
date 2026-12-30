// What the Physical screens show. No React Native imports.
import type { SupabaseClient } from '@supabase/supabase-js'
import { formatDuration } from '@/features/learning/learning-domain'
import { DISTANCE_UNITS, MEASUREMENT_FIELDS, PHYSICAL_LIMITS, WEIGHT_UNITS, describeMeasurements, formatClock, formatNumber, formatPace } from '@/features/physical/physical-domain'
import { getPhysicalData, getWorkoutDetail, type ActivityItem } from '@/features/physical/physical-service'
import { clock, moment } from './clock'
import type { FormField } from './form-fields'

export async function loadPhysical(client: SupabaseClient, userId: string) {
  const now = await clock(client, userId)
  return { ...(await getPhysicalData(client, userId, now.today, now.timeZone)), ...now }
}
export const loadWorkout = async (client: SupabaseClient, userId: string, workoutId: string) => ({ detail: await getWorkoutDetail(client, userId, workoutId), ...(await clock(client, userId)) })

const units = (values: readonly string[]) => values.map((value) => ({ value, label: value }))
const notes: FormField = { name: 'notes', label: 'Notes', kind: 'long', max: PHYSICAL_LIMITS.notes }
const when = (today: string, nowTime: string): FormField[] => [{ name: 'date', label: 'Date', kind: 'date', required: true, value: today }, { name: 'time', label: 'Time', kind: 'time', value: nowTime }]
export const weightUnit = (value: string): FormField => ({ name: 'unit', label: 'Weight unit', kind: 'choice', options: units(WEIGHT_UNITS), value })

export const physicalForms = ({ today, nowTime, latestWeight }: { today: string; nowTime: string; latestWeight: { unit: string } | null }) => ({
  workout: [
    { name: 'title', label: 'Workout', max: PHYSICAL_LIMITS.title, placeholder: 'Upper body, yoga, football' }, ...when(today, nowTime),
    { name: 'restDay', label: 'Rest day', kind: 'many', options: [{ value: 'on', label: 'This was a planned rest day' }] }, notes,
  ],
  run: [
    { name: 'distance', label: 'Distance', kind: 'number', required: true, max: 8, placeholder: '5.2' },
    { name: 'unit', label: 'Distance unit', kind: 'choice', options: units(DISTANCE_UNITS), value: 'km' },
    { name: 'duration', label: 'Duration', required: true, max: 9, placeholder: '28:45', hint: 'Minutes, m:ss or h:mm:ss.' }, ...when(today, nowTime), notes,
  ],
  sleep: [
    { name: 'date', label: 'Night of', kind: 'date', required: true },
    { name: 'hours', label: 'Hours', kind: 'number', required: true, max: 2, placeholder: '7' }, { name: 'minutes', label: 'Minutes', kind: 'number', max: 2, placeholder: '30' },
    { name: 'recovery', label: 'Recovery score, 0 to 100 (optional)', kind: 'number', max: 3 }, { ...notes, hint: 'One entry per night. Saving the same night again replaces it.' },
  ],
  body: [
    { name: 'weight', label: 'Weight', kind: 'number', max: 8, placeholder: '72.4' }, weightUnit(latestWeight?.unit ?? 'kg'),
    ...MEASUREMENT_FIELDS.map(({ key, label }): FormField => ({ name: key, label: key === 'body_fat' ? label : `${label} (cm, or in with lb)`, kind: 'number', max: 6 })), ...when(today, nowTime), notes,
  ],
}) satisfies Record<string, FormField[]>

export function describeActivity(item: ActivityItem, timeZone: string): { title: string; detail: string } {
  const time = moment(item.at, timeZone, { hour: 'numeric', minute: '2-digit' })
  const join = (parts: Array<string | null | undefined>) => parts.filter(Boolean).join(', ')
  if (item.kind === 'workout') {
    if (item.workout.rest_day) return { title: 'Rest day', detail: item.workout.notes ?? '' }
    return { title: item.workout.title, detail: join([time, item.exerciseCount === 0 ? 'no exercises logged' : item.exerciseCount === 1 ? '1 exercise' : `${item.exerciseCount} exercises`]) }
  }
  if (item.kind === 'run') {
    const { distance, distance_unit: unit, duration_seconds: seconds } = item.run
    return { title: `Run, ${formatNumber(distance, 2)} ${unit}`, detail: join([time, formatClock(seconds), formatPace(seconds, distance, unit), item.run.notes]) }
  }
  if (item.kind === 'body') {
    const { weight, weight_unit: unit, measurements, notes: note } = item.body
    return { title: weight === null ? 'Measurements' : `Weight, ${formatNumber(weight)} ${unit}`, detail: join([time, describeMeasurements(measurements), note]) }
  }
  const { duration_minutes: minutes, recovery_score: recovery, notes: note } = item.sleep
  return { title: `Sleep, ${formatDuration(minutes)}`, detail: join([recovery === null ? null : `recovery ${recovery} of 100`, note]) }
}
