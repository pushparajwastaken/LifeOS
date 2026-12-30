'use server'

import { revalidatePath } from 'next/cache'
import { getOwnedSubject } from '@/features/academic/academic-service'
import { examInputSchema } from '@/features/academic/exam-domain'
import { getSubjectOptions, type SubjectOption } from '@/features/academic/subject-options'
import { getLocalDateKey, normalizeHabitSchedule } from '@/features/habits/habit-domain'
import { habitRow } from '@/features/habits/habit-row'
import { zonedLocalToUtcIso } from '@/features/learning/learning-domain'
import { noteInputToRow } from '@/features/notes/note-domain'
import { NO_TIME_ZONE, UNREADABLE, notSavedMessage, readQuickAdd, signInMessage } from '@/features/quick-add/quick-add-domain'
import { getCommandSession, readTimeZone, type CommandSession } from '@/features/search/command-session'
import { recordHref } from '@/features/search/search-domain'
import { dueWallClock } from '@/features/tasks/task-domain'
import { EMPTY_TITLE, EXAM_NEEDS_DATE, addItemSchema, type AddItem, type AddItemKind } from './add-domain'

export type AddItemResult = { ok: true; kind: AddItemKind; title: string; href: string } | { ok: false; message: string }
export type AddContext = { timeZone: string; subjects: SubjectOption[] }

type SignedIn = Extract<CommandSession, { ok: true }>
type NewRow = { table: string; row: Record<string, unknown>; href: (id: string) => string } | { refused: string }

const HABIT_NAME_MAX = 120

/** What the Add box needs to read dates and subjects. Null means it could not be read. */
export async function getAddContextAction(): Promise<AddContext | null> {
  const session = await getCommandSession()
  if (!session.ok) return null
  const [timeZone, subjects] = await Promise.all([readTimeZone(session.supabase, session.userId), getSubjectOptions(session.supabase, session.userId)])
  return timeZone ? { timeZone, subjects } : null
}

async function newRow({ supabase, userId }: SignedIn, { kind, title, date, subjectId }: AddItem): Promise<NewRow> {
  if (kind === 'exam') {
    if (!date) return { refused: EXAM_NEEDS_DATE }
    const parsed = examInputSchema.safeParse({ title, date, time: '', subjectId: subjectId ?? '', notes: '' })
    if (!parsed.success) return { refused: 'Keep the title to 180 characters or fewer.' }
    return { table: 'exams', row: { title: parsed.data.title, exam_date: date, exam_time: null, subject_id: subjectId }, href: () => '/academic#exams' }
  }
  if (kind === 'note') {
    const parsed = readQuickAdd({ kind: 'note', title, body: '' })
    if (!parsed.ok || parsed.kind !== 'note') return { refused: parsed.ok ? UNREADABLE : parsed.message }
    return { table: 'knowledge_notes', row: { ...noteInputToRow(parsed.data), subject_id: subjectId }, href: (id) => recordHref('note', id, title, null) }
  }
  if (kind === 'habit') {
    if (title.length > HABIT_NAME_MAX) return { refused: `Keep the habit to ${HABIT_NAME_MAX} characters or fewer.` }
    const timeZone = await readTimeZone(supabase, userId)
    if (!timeZone) return { refused: NO_TIME_ZONE }
    const now = new Date()
    const schedule = normalizeHabitSchedule({ startDate: getLocalDateKey(now, timeZone) }, 'daily', now.toISOString(), timeZone)
    const habit = { name: title, description: '', pillar: 'personal', trackingType: 'boolean', targetValue: null, unit: '' }
    return { table: 'habits', row: habitRow(habit, schedule), href: (id) => `/habits/${id}` }
  }
  const parsed = readQuickAdd({ kind: 'task', title, dueDate: date ?? '' })
  if (!parsed.ok || parsed.kind !== 'task') return { refused: parsed.ok ? UNREADABLE : parsed.message }
  const due = dueWallClock(parsed.data)
  const timeZone = due ? await readTimeZone(supabase, userId) : null
  if (due && !timeZone) return { refused: NO_TIME_ZONE }
  return {
    table: 'tasks',
    row: {
      title: parsed.data.title, status: 'todo', priority: parsed.data.priority, subject_id: subjectId,
      due_at: due && timeZone ? zonedLocalToUtcIso(due.date, due.time, timeZone) : null,
    },
    href: (id) => recordHref('task', id, title, 'todo'),
  }
}

/** Saves one thing from the Add box and reports back, so the typed text stays if something goes wrong. */
export async function addItemAction(input: AddItem): Promise<AddItemResult> {
  const parsed = addItemSchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: `${UNREADABLE} Nothing was added.` }
  const item = parsed.data
  if (!item.title) return { ok: false, message: EMPTY_TITLE }
  const session = await getCommandSession()
  if (!session.ok) return { ok: false, message: signInMessage(session.reason) }
  if (item.subjectId && !(await getOwnedSubject(session.supabase, session.userId, item.subjectId))) {
    return { ok: false, message: 'That subject could not be found. Nothing was added; close this box and try again.' }
  }
  const made = await newRow(session, item)
  if ('refused' in made) return { ok: false, message: made.refused }
  const { data, error } = await session.supabase.from(made.table).insert({ user_id: session.userId, ...made.row }).select('id').single()
  if (error || !data) return { ok: false, message: notSavedMessage(error) }
  // Any page may be open behind the box, and several show what was added.
  revalidatePath('/', 'layout')
  return { ok: true, kind: item.kind, title: item.title, href: made.href(data.id) }
}
