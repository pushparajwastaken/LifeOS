// Exams and their countdowns (table exams). Dates are plain local dates, compared with "now" in the profile timezone.
import { z } from 'zod'
import { utcToZonedParts } from '../learning/learning-domain.ts'
import { dateKey, optionalText, requiredText } from '../pillars/pillar-domain.ts'

/** Mirrors the checks on public.exams. */
export const EXAM_LIMITS = { title: 180, notes: 2000 } as const

const emptyToNull = (value: string) => (value === '' ? null : value)

export const examInputSchema = z.object({
  title: requiredText(EXAM_LIMITS.title),
  date: dateKey,
  time: z.string().trim().transform(emptyToNull).pipe(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable()),
  subjectId: z.string().trim().transform(emptyToNull).pipe(z.string().uuid().nullable()),
  // Browsers send line breaks as two characters but count them as one against maxlength.
  notes: z.string().transform((value) => value.replace(/\r\n/g, '\n')).pipe(optionalText(EXAM_LIMITS.notes)),
})

/** The local date and time (HH:MM) an exam is compared with. */
export type ExamClock = { date: string; time: string }
type ExamWhen = { exam_date: string; exam_time: string | null }
type ExamResult = { assessment_id: string | null; result_skipped: boolean }

export const examClock = (now: Date, timeZone: string): ExamClock => utcToZonedParts(now.toISOString(), timeZone)

export function daysUntil(date: string, today: string): number {
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000)
}

/** Follows an exam's title: "today", "tomorrow" or "in 12 days". For upcoming exams only. */
export function countdownLabel(date: string, today: string): string {
  const days = daysUntil(date, today)
  if (days <= 0) return 'today'
  return days === 1 ? 'tomorrow' : `in ${days.toLocaleString('en-US')} days`
}

/** The database returns times as HH:MM:SS; forms use HH:MM. */
export const examTimeValue = (time: string | null) => time?.slice(0, 5) ?? ''

export function examTimeLabel(time: string): string {
  return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', hour: 'numeric', minute: '2-digit' }).format(new Date(`2000-01-01T${examTimeValue(time)}:00Z`))
}

/** Past once its day is over, or once its start time today has been reached. */
export function isPastExam(exam: ExamWhen, now: ExamClock): boolean {
  if (exam.exam_date !== now.date) return exam.exam_date < now.date
  return exam.exam_time !== null && examTimeValue(exam.exam_time) <= now.time
}

export function awaitsResult(exam: ExamWhen & ExamResult, now: ExamClock): boolean {
  return isPastExam(exam, now) && !exam.assessment_id && !exam.result_skipped
}

/** Exams without a time sort after the timed ones of the same day. */
function compareWhen(a: ExamWhen, b: ExamWhen): number {
  const [left, right] = [a, b].map((exam) => `${exam.exam_date} ${examTimeValue(exam.exam_time) || '99'}`)
  return left < right ? -1 : left > right ? 1 : 0
}

/** Upcoming exams soonest first, past ones newest first. */
export function splitExams<T extends ExamWhen>(exams: readonly T[], now: ExamClock): { upcoming: T[]; past: T[] } {
  const sorted = [...exams].sort(compareWhen)
  return {
    upcoming: sorted.filter((exam) => !isPastExam(exam, now)),
    past: sorted.filter((exam) => isPastExam(exam, now)).reverse(),
  }
}

export function nextExam<T extends ExamWhen>(exams: readonly T[], now: ExamClock): T | null {
  return splitExams(exams, now).upcoming[0] ?? null
}
