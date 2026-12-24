'use server'

import { z } from 'zod'
import { actionSession, field, finisher, localClock, requireId, type ActionSession, type Finish } from '@/features/pillars/pillar-actions-kit'
import {
  FAILURE_REASONS,
  HABIT_PILLARS,
  isDateKey,
  getWeekdayIndex,
  normalizeHabitSchedule,
  serializeHabitReflection,
  type BehaviorDesign,
  type Habit,
  type HabitSchedule,
} from './habit-domain'

const finish: Finish = finisher('/habits', '/')

/** Every habit action works with the user's date, so none of them runs without it. */
async function dayContext(path: string) {
  const session = await actionSession()
  return { ...session, ...(await localClock(session, path)) }
}
type ActionContext = Awaited<ReturnType<typeof dayContext>>

const uuidSchema = z.string().uuid()
const dateKeySchema = z.string().refine(isDateKey, 'Enter a valid calendar date.')
const failureReasonIds = FAILURE_REASONS.map(({ value }) => value) as [
  (typeof FAILURE_REASONS)[number]['value'],
  ...(typeof FAILURE_REASONS)[number]['value'][],
]
const textSchema = (max: number) => z.string().trim().max(max)

const habitInputSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: textSchema(2000),
  pillar: z.enum(HABIT_PILLARS),
  trackingType: z.enum(['boolean', 'numeric', 'duration']),
  targetValue: z.number().positive().max(1_000_000).nullable(),
  unit: textSchema(32),
  daysOfWeek: z.array(z.number().int().min(0).max(6)).min(1).max(7),
  startDate: dateKeySchema,
  endDate: dateKeySchema.nullable(),
  timeOfDay: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/).nullable(),
  location: textSchema(160),
  identity: textSchema(500),
  cue: textSchema(500),
  craving: textSchema(500),
  routine: textSchema(500),
  reward: textSchema(500),
  stackAfterHabitId: uuidSchema.nullable(),
  twoMinuteVersion: textSchema(500),
  smallestCompletion: textSchema(500),
  environmentPrep: textSchema(500),
  friction: textSchema(500),
  environmentChange: textSchema(500),
  obvious: textSchema(500),
  attractive: textSchema(500),
  easy: textSchema(500),
  satisfying: textSchema(500),
  isKeystone: z.boolean(),
  relatedHabitIds: z.array(uuidSchema).max(20),
}).superRefine((value, context) => {
  if (new Set(value.daysOfWeek).size !== value.daysOfWeek.length) {
    context.addIssue({ code: 'custom', path: ['daysOfWeek'], message: 'Choose each weekday only once.' })
  }
  if (new Set(value.relatedHabitIds).size !== value.relatedHabitIds.length) {
    context.addIssue({ code: 'custom', path: ['relatedHabitIds'], message: 'Choose each related habit only once.' })
  }
  if (value.endDate && value.endDate < value.startDate) {
    context.addIssue({ code: 'custom', path: ['endDate'], message: 'The end date must be on or after the start date.' })
  }
  if (value.trackingType !== 'boolean' && value.targetValue === null) {
    context.addIssue({ code: 'custom', path: ['targetValue'], message: 'A measurable habit needs a target greater than zero.' })
  }
  if (value.trackingType !== 'boolean' && !value.unit) {
    context.addIssue({ code: 'custom', path: ['unit'], message: 'Add a measurement unit for this habit.' })
  }
})

const checkInSchema = z.object({
  logDate: dateKeySchema,
  mode: z.enum(['complete', 'minimum', 'skip', 'undo']),
  value: z.number().min(0).max(1_000_000).nullable(),
  note: textSchema(3000),
  skippedReason: z.enum(failureReasonIds).nullable(),
  prevented: textSchema(1200),
  systemArea: textSchema(1200),
  adjustment: textSchema(1200),
  additionalNote: textSchema(2000),
})

function actionPath(formData: FormData, habitId: string): string {
  const origin = field(formData, 'origin')
  if (origin === 'dashboard') return '/'
  if (origin === 'overview') return '/habits'
  return `/habits/${habitId}`
}

function parseHabitInput(formData: FormData, today: string) {
  const rawTarget = field(formData, 'targetValue').trim()
  const rawTime = field(formData, 'timeOfDay').trim()
  const rawStack = field(formData, 'stackAfterHabitId').trim()
  const rawEndDate = field(formData, 'endDate').trim()
  return habitInputSchema.safeParse({
    name: field(formData, 'name'),
    description: field(formData, 'description'),
    pillar: field(formData, 'pillar'),
    trackingType: field(formData, 'trackingType') || 'boolean',
    targetValue: rawTarget ? Number(rawTarget) : null,
    unit: field(formData, 'unit'),
    daysOfWeek: formData.getAll('daysOfWeek').flatMap((value) => {
      if (typeof value !== 'string' || !/^\d$/.test(value)) return []
      return [Number(value)]
    }),
    startDate: field(formData, 'startDate') || today,
    endDate: rawEndDate || null,
    timeOfDay: rawTime || null,
    location: field(formData, 'location'),
    identity: field(formData, 'identity'),
    cue: field(formData, 'cue'),
    craving: field(formData, 'craving'),
    routine: field(formData, 'routine'),
    reward: field(formData, 'reward'),
    stackAfterHabitId: rawStack || null,
    twoMinuteVersion: field(formData, 'twoMinuteVersion'),
    smallestCompletion: field(formData, 'smallestCompletion'),
    environmentPrep: field(formData, 'environmentPrep'),
    friction: field(formData, 'friction'),
    environmentChange: field(formData, 'environmentChange'),
    obvious: field(formData, 'obvious'),
    attractive: field(formData, 'attractive'),
    easy: field(formData, 'easy'),
    satisfying: field(formData, 'satisfying'),
    isKeystone: formData.get('isKeystone') === 'on',
    relatedHabitIds: formData.getAll('relatedHabitIds').filter((value): value is string => typeof value === 'string'),
  })
}

function toSchedule(
  input: z.infer<typeof habitInputSchema>,
  existing: HabitSchedule | null,
  archivedAt: string | null = null,
): HabitSchedule {
  const behavior: BehaviorDesign = {
    identity: input.identity,
    cue: input.cue,
    craving: input.craving,
    routine: input.routine,
    reward: input.reward,
    stackAfterHabitId: input.stackAfterHabitId ?? '',
    twoMinuteVersion: input.twoMinuteVersion,
    smallestCompletion: input.smallestCompletion,
    environmentPrep: input.environmentPrep,
    friction: input.friction,
    environmentChange: input.environmentChange,
    obvious: input.obvious,
    attractive: input.attractive,
    easy: input.easy,
    satisfying: input.satisfying,
    isKeystone: input.isKeystone,
    relatedHabitIds: input.relatedHabitIds,
  }
  return {
    ...((existing ?? {}) as Record<string, unknown>),
    version: 1,
    daysOfWeek: [...input.daysOfWeek].sort((a, b) => a - b),
    startDate: input.startDate,
    endDate: input.endDate,
    archivedAt,
    timeOfDay: input.timeOfDay ?? '',
    location: input.location,
    behavior,
  }
}

function cadenceForDays(days: number[]): Habit['cadence_type'] {
  if (days.length === 7) return 'daily'
  if (days.length === 1) return 'weekly'
  return 'custom'
}

async function validateRelatedHabits(
  supabase: ActionSession['supabase'],
  userId: string,
  habitId: string | null,
  input: z.infer<typeof habitInputSchema>,
): Promise<boolean> {
  const references = [...new Set([
    ...input.relatedHabitIds,
    ...(input.stackAfterHabitId ? [input.stackAfterHabitId] : []),
  ])]
  if (habitId && references.includes(habitId)) return false
  if (references.length === 0) return true
  const { data, error } = await supabase
    .from('habits')
    .select('id')
    .eq('user_id', userId)
    .in('id', references)
  return !error && (data?.length ?? 0) === references.length
}

async function getOwnedHabit(context: ActionContext, habitId: string): Promise<Habit | null> {
  const { data, error } = await context.supabase
    .from('habits')
    .select('id,name,description,pillar,cadence_type,schedule,tracking_type,target_value,unit,active,created_at,updated_at')
    .eq('id', habitId)
    .eq('user_id', context.userId)
    .maybeSingle()
  if (error || !data) return null
  const row = data as unknown as Habit
  return {
    ...row,
    target_value: row.target_value === null ? null : Number(row.target_value),
    schedule: normalizeHabitSchedule(row.schedule, row.cadence_type, row.created_at, context.timeZone),
  }
}

function isLogDateAllowed(habit: Habit, date: string, today: string): boolean {
  if (date > today || date < habit.schedule.startDate) return false
  if (habit.schedule.endDate && date > habit.schedule.endDate) return false
  if (!habit.active && (!habit.schedule.archivedAt || date > habit.schedule.archivedAt)) return false
  return true
}

export async function createHabitAction(formData: FormData): Promise<void> {
  const context = await dayContext('/habits')
  const parsed = parseHabitInput(formData, context.today)
  if (!parsed.success) finish('/habits', 'input-invalid')
  const input = parsed.data
  if (!(await validateRelatedHabits(context.supabase, context.userId, null, input))) {
    finish('/habits', 'reference-invalid')
  }

  const schedule = toSchedule(input, null)
  const { data, error } = await context.supabase
    .from('habits')
    .insert({
      user_id: context.userId,
      name: input.name,
      description: input.description || null,
      pillar: input.pillar,
      cadence_type: cadenceForDays(input.daysOfWeek),
      schedule,
      tracking_type: input.trackingType,
      target_value: input.trackingType === 'boolean' ? null : input.targetValue,
      unit: input.trackingType === 'boolean' ? null : input.unit,
      active: true,
    })
    .select('id')
    .single()

  if (error || !data) finish('/habits', 'save-failed')
  finish(`/habits/${data.id}`, 'habit-created')
}

export async function updateHabitAction(formData: FormData): Promise<void> {
  const habitId = requireId(formData, 'habitId', '/habits')
  const context = await dayContext(`/habits/${habitId}`)
  const existing = await getOwnedHabit(context, habitId)
  if (!existing) finish('/habits', 'record-not-found')

  const parsed = parseHabitInput(formData, context.today)
  if (!parsed.success) finish(`/habits/${habitId}`, 'input-invalid')
  const input = parsed.data
  if (!(await validateRelatedHabits(context.supabase, context.userId, habitId, input))) {
    finish(`/habits/${habitId}`, 'reference-invalid')
  }

  const active = existing.active && !(input.endDate && input.endDate < context.today)
  const archivedAt = active
    ? null
    : existing.schedule.archivedAt ?? context.today
  const schedule = toSchedule(input, existing.schedule, archivedAt)
  const { data, error } = await context.supabase
    .from('habits')
    .update({
      name: input.name,
      description: input.description || null,
      pillar: input.pillar,
      cadence_type: cadenceForDays(input.daysOfWeek),
      schedule,
      tracking_type: input.trackingType,
      target_value: input.trackingType === 'boolean' ? null : input.targetValue,
      unit: input.trackingType === 'boolean' ? null : input.unit,
      active,
      updated_at: new Date().toISOString(),
    })
    .eq('id', habitId)
    .eq('user_id', context.userId)
    .select('id')
    .maybeSingle()

  if (error || !data) finish(`/habits/${habitId}`, 'save-failed')
  finish(`/habits/${habitId}`, 'habit-updated')
}

export async function saveHabitCheckInAction(formData: FormData): Promise<void> {
  const habitId = requireId(formData, 'habitId', '/habits')
  const path = actionPath(formData, habitId)
  const context = await dayContext(path)
  const rawValue =field(formData, 'value').trim()
  const rawReason = field(formData, 'skippedReason').trim()
  const parsed = checkInSchema.safeParse({
    logDate: field(formData, 'logDate') || context.today,
    mode: field(formData, 'mode') || 'complete',
    value: rawValue ? Number(rawValue) : null,
    note: field(formData, 'note'),
    skippedReason: rawReason || null,
    prevented: field(formData, 'prevented'),
    systemArea: field(formData, 'systemArea'),
    adjustment: field(formData, 'adjustment'),
    additionalNote: field(formData, 'additionalNote'),
  })
  if (!parsed.success) finish('/habits', 'input-invalid')

  const input = parsed.data
  const habit = await getOwnedHabit(context, habitId)
  if (!habit) finish(path, 'record-not-found')

  const { data: existingLog, error: existingError } = await context.supabase
    .from('habit_logs')
    .select('id,status,note,skipped_reason')
    .eq('user_id', context.userId)
    .eq('habit_id', habit.id)
    .eq('log_date', input.logDate)
    .maybeSingle()
  if (existingError) finish(path, 'save-failed')

  if (input.mode === 'undo') {
    if (!existingLog) finish(path, 'habit-cleared')
    const { error } = await context.supabase
      .from('habit_logs')
      .delete()
      .eq('id', existingLog.id)
      .eq('user_id', context.userId)
      .eq('habit_id', habit.id)
    if (error) finish(path, 'save-failed')
    finish(path, 'habit-cleared')
  }

  if (!habit.active || !isLogDateAllowed(habit, input.logDate, context.today)) {
    finish(path, 'date-not-available')
  }
  if (!isHabitScheduledForForm(habit, input.logDate)) {
    finish(path, 'date-not-scheduled')
  }

  let status: 'completed' | 'partial' | 'skipped'
  let value: number | null = null
  let durationSeconds: number | null = null
  let skippedReason: string | null = null
  let note: string | null = input.note || existingLog?.note || null

  if (input.mode === 'skip') {
    if (!input.skippedReason) finish(path, 'reason-required')
    if (existingLog && existingLog.status !== 'skipped') {
      finish(path, 'already-logged')
    }
    status = 'skipped'
    skippedReason = input.skippedReason
    note = serializeHabitReflection({
      prevented: input.prevented,
      systemArea: input.systemArea,
      adjustment: input.adjustment,
      additionalNote: input.additionalNote,
    })
  } else {
    if (input.mode === 'minimum' && !habit.schedule.behavior.twoMinuteVersion && !habit.schedule.behavior.smallestCompletion) {
      finish(path, 'minimum-not-set')
    }
    let measuredValue: number | null = null
    if (habit.tracking_type === 'boolean') {
      status = input.mode === 'minimum' ? 'partial' : 'completed'
    } else {
      if (input.value === null) finish(path, 'value-required')
      measuredValue = input.value
      if (habit.tracking_type === 'duration') {
        const unit = getDurationUnit(habit.unit)
        if (input.value > unit.maxPerDay) finish(path, 'value-invalid')
        durationSeconds = Math.round(input.value * unit.secondsPerUnit)
      } else {
        value = input.value
      }
      status = habit.target_value === null
        ? input.mode === 'minimum' ? 'partial' : 'completed'
        : measuredValue >= habit.target_value ? 'completed' : 'partial'
    }
    skippedReason = null
  }

  const logValues = {
    status,
    value,
    duration_seconds: durationSeconds,
    skipped_reason: skippedReason,
    note,
    updated_at: new Date().toISOString(),
  }

  if (existingLog) {
    const { data, error } = await context.supabase
      .from('habit_logs')
      .update(logValues)
      .eq('id', existingLog.id)
      .eq('user_id', context.userId)
      .eq('habit_id', habit.id)
      .select('id')
      .maybeSingle()
    if (error || !data) finish(path, 'save-failed')
  } else {
    const { error } = await context.supabase.from('habit_logs').insert({
      user_id: context.userId,
      habit_id: habit.id,
      log_date: input.logDate,
      ...logValues,
    })
    if (error) finish(path, error.code === '23505' ? 'already-logged' : 'save-failed')
  }

  finish(path, input.mode === 'skip' ? 'reflection-saved' : 'habit-saved')
}

function isHabitScheduledForForm(habit: Habit, date: string): boolean {
  return habit.schedule.daysOfWeek.includes(getWeekdayIndex(date))
}

async function setHabitArchived(formData: FormData, active: boolean): Promise<void> {
  const habitId = requireId(formData, 'habitId', '/habits')
  const context = await dayContext(`/habits/${habitId}`)
  const existing = await getOwnedHabit(context, habitId)
  if (!existing) finish('/habits', 'record-not-found')

  const schedule: HabitSchedule = {
    ...existing.schedule,
    archivedAt: active ? null : context.today,
  }
  const { data, error } = await context.supabase
    .from('habits')
    .update({ active, schedule, updated_at: new Date().toISOString() })
    .eq('id', habitId)
    .eq('user_id', context.userId)
    .select('id')
    .maybeSingle()
  if (error || !data) finish(`/habits/${habitId}`, 'save-failed')
  finish(`/habits/${habitId}`, active ? 'habit-restored' : 'habit-archived')
}

export async function archiveHabitAction(formData: FormData): Promise<void> {
  await setHabitArchived(formData, false)
}

export async function restoreHabitAction(formData: FormData): Promise<void> {
  await setHabitArchived(formData, true)
}

function getDurationUnit(unit: string | null) {
  const normalized = unit?.trim().toLowerCase()
  if (['hour', 'hours', 'hr', 'hrs', 'h'].includes(normalized ?? '')) {
    return { secondsPerUnit: 3600, maxPerDay: 24 }
  }
  if (['second', 'seconds', 'sec', 'secs', 's'].includes(normalized ?? '')) {
    return { secondsPerUnit: 1, maxPerDay: 86400 }
  }
  return { secondsPerUnit: 60, maxPerDay: 1440 }
}
