// Focus timer rules. Pure TypeScript (plus zod) so node:test can import it directly.
// Values and the focused-time formula mirror supabase/migrations/20261229100000_study_features.sql;
// tests/focus-domain.test.mjs checks them against that file.
import { z } from 'zod'
import { SESSION_LIMITS, SESSION_TYPES, type SessionType } from '../learning/learning-domain.ts'
import { uuidSchema } from '../quests/quest-domain.ts'

export const FOCUS_KINDS = ['study', 'work'] as const
export type FocusKind = (typeof FOCUS_KINDS)[number]
export const FOCUS_KIND_LABELS: Record<FocusKind, string> = { study: 'Study', work: 'Work' }

export const FOCUS_MODES = ['stopwatch', 'pomodoro'] as const
export type FocusMode = (typeof FOCUS_MODES)[number]
export const FOCUS_MODE_LABELS: Record<FocusMode, string> = { stopwatch: 'Stopwatch', pomodoro: 'Pomodoro' }

export const FOCUS_DEFAULTS = { focus: 25, break: 5 } as const
export const FOCUS_LIMITS = {
  topic: SESSION_LIMITS.topic,
  maxMinutes: SESSION_LIMITS.maxMinutes,
  minFocus: 5, maxFocus: 180,
  minBreak: 1, maxBreak: 60,
  maxEarlier: 720,
} as const

/** The caller's timer. Elapsed time is `elapsedSeconds` plus the time since `runningSince` (null while paused). */
export type FocusTimer = {
  id: string
  kind: FocusKind
  topic: string | null
  /** Name of the subject, quest or project. */
  linkName: string | null
  sessionType: SessionType
  mode: FocusMode
  focusMinutes: number
  breakMinutes: number
  earlierMinutes: number
  runningSince: string | null
  elapsedSeconds: number
}

/** Seconds of focus in `elapsed`: all of it for a stopwatch, only the focus phases for a Pomodoro. */
export function focusSeconds(mode: FocusMode, focusMinutes: number, breakMinutes: number, elapsed: number): number {
  if (mode !== 'pomodoro') return elapsed
  const focus = focusMinutes * 60
  const round = focus + breakMinutes * 60
  return Math.floor(elapsed / round) * focus + Math.min(elapsed % round, focus)
}

export function elapsedSeconds(timer: Pick<FocusTimer, 'elapsedSeconds' | 'runningSince'>, now: number): number {
  if (!timer.runningSince) return timer.elapsedSeconds
  return timer.elapsedSeconds + Math.max(0, Math.floor((now - Date.parse(timer.runningSince)) / 1000))
}

export type FocusPhase = { phase: 'focus' | 'break'; round: number; secondsLeft: number }

/** Where a Pomodoro timer is. It follows from the elapsed time, so nothing is saved when a phase ends. */
export function phaseAt(timer: Pick<FocusTimer, 'mode' | 'focusMinutes' | 'breakMinutes'>, elapsed: number): FocusPhase | null {
  if (timer.mode !== 'pomodoro') return null
  const focus = timer.focusMinutes * 60
  const length = focus + timer.breakMinutes * 60
  const into = elapsed % length
  const round = Math.floor(elapsed / length) + 1
  return into < focus ? { phase: 'focus', round, secondsLeft: focus - into } : { phase: 'break', round, secondsLeft: length - into }
}

/** 75 becomes "1:15", 3675 becomes "1:01:15". */
export function formatClock(seconds: number): string {
  const two = (value: number) => String(value).padStart(2, '0')
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor(seconds / 60) % 60
  return hours > 0 ? `${hours}:${two(minutes)}:${two(seconds % 60)}` : `${minutes}:${two(seconds % 60)}`
}

export function timerLabel(timer: Pick<FocusTimer, 'kind' | 'topic' | 'linkName'>): string {
  return [timer.linkName, timer.topic].filter(Boolean).join(' · ') || FOCUS_KIND_LABELS[timer.kind]
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

const blankToNull = (value: unknown) => (typeof value === 'string' && value.trim() === '' ? null : value)
const optionalId = z.preprocess(blankToNull, uuidSchema.nullable())
/** A whole number from a form field; an empty field means `fallback`. */
const minutesField = (min: number, max: number, fallback: number) => z.preprocess(
  (value) => (typeof value === 'string' ? (value.trim() === '' ? fallback : Number(value)) : value),
  z.number().int().min(min).max(max),
)

export const startInputSchema = z
  .object({
    kind: z.enum(FOCUS_KINDS),
    subjectId: optionalId,
    questId: optionalId,
    projectId: optionalId,
    topic: z.preprocess(blankToNull, z.string().trim().max(FOCUS_LIMITS.topic).nullable()),
    sessionType: z.preprocess((value) => blankToNull(value) ?? 'study', z.enum(SESSION_TYPES)),
    mode: z.enum(FOCUS_MODES),
    focusMinutes: minutesField(FOCUS_LIMITS.minFocus, FOCUS_LIMITS.maxFocus, FOCUS_DEFAULTS.focus),
    breakMinutes: minutesField(FOCUS_LIMITS.minBreak, FOCUS_LIMITS.maxBreak, FOCUS_DEFAULTS.break),
    earlierMinutes: minutesField(0, FOCUS_LIMITS.maxEarlier, 0),
  })
  .transform((value) => (value.kind === 'study' ? { ...value, projectId: null } : { ...value, subjectId: null, questId: null }))
  .refine((value) => Boolean(value.kind === 'study' ? value.subjectId || value.questId || value.topic : value.projectId), {
    message: 'Choose what the time is for.',
  })

export type StartInput = z.infer<typeof startInputSchema>

export const timerIdSchema = z.object({ timerId: uuidSchema })
export const runningInputSchema = timerIdSchema.extend({ running: z.boolean() })
/** `minutes` is the real length, given only when the timer ran for over four hours. `ask` wants the subject question back. */
export const finishInputSchema = timerIdSchema.extend({
  minutes: z.number().int().min(1).max(FOCUS_LIMITS.maxMinutes).nullable().default(null),
  ask: z.boolean().optional(),
})
export const startTaskInputSchema = z.object({ taskId: uuidSchema })
