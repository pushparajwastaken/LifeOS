// Quick add rules: dates at the end of a task title, the keyboard shortcut and input checks.
// Pure TypeScript with no app imports, so node:test can load it directly. Validation reuses each module's own schema.
import { SESSION_LIMITS, sessionInputSchema, type SessionInput } from '../learning/learning-domain.ts'
import { NOTE_LIMITS, noteInputSchema, type NoteInput } from '../notes/note-domain.ts'
import { addDays, isDateKey } from '../pillars/pillar-domain.ts'
import { RESOURCE_LIMITS, canonicalizeUrl, resourceInputSchema, type CanonicalUrl, type ResourceInput } from '../resources/resource-domain.ts'
import { recordHref, type AddKind } from '../search/search-domain.ts'
import { TASK_LIMITS, taskInputSchema, type TaskInput } from '../tasks/task-domain.ts'

// ---------------------------------------------------------------------------
// Dates in task titles
// ---------------------------------------------------------------------------

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
const MONTH = `(?:${MONTHS.map((month) => `${month}|${month.slice(0, 3)}`).join('|')}|sept)`
const DAY_NUMBER = '\\d{1,2}(?:st|nd|rd|th)?'
const DAY_AND_MONTH = `(?:${DAY_NUMBER}\\s+${MONTH}|${MONTH}\\s+${DAY_NUMBER})(?:\\s+\\d{4})?`
const DATE_AT_END = new RegExp(`^(.*\\S)\\s+(today|tomorrow|${WEEKDAYS.join('|')}|\\d{4}-\\d{2}-\\d{2}|${DAY_AND_MONTH})$`, 'i')
const JOINING_AT_END = /^(?:(.*\S)\s+)?(?:due on|due by|due|on|by)(?:\s+the)?$/i
/** "next friday" and "every friday" mean something else, so they are left in the title. */
const CHANGES_MEANING = /(?:^|\s)(?:next|last|this|every|each|previous|past)$/i

export type TitleDate = { date: string; phrase: string }

/** "12 january" without a year is the next one, today included. Null when the day doesn't exist. */
function dayAndMonth(text: string, today: string): string | null {
  const words = text.split(/\s+/)
  const month = MONTHS.findIndex((name) => words.some((word) => /^[a-z]{3,}$/.test(word) && name.startsWith(word.slice(0, 3)))) + 1
  const day = Number.parseInt(words.find((word) => /^\d{1,2}(?:\D|$)/.test(word)) ?? '', 10)
  const year = words.find((word) => /^\d{4}$/.test(word))
  if (!month || !day) return null
  const inYear = (value: number) => `${value}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  if (year) return isDateKey(inYear(Number(year))) ? inYear(Number(year)) : null
  const thisYear = Number(today.slice(0, 4))
  return [inYear(thisYear), inYear(thisYear + 1)].find((date) => isDateKey(date) && date >= today) ?? null
}

function dateFor(word: string, today: string): string | null {
  const text = word.toLowerCase()
  if (/^(?:\d{1,2}\D|[a-z]+\s)/.test(text)) return dayAndMonth(text, today)
  if (text === 'today') return today
  if (text === 'tomorrow') return addDays(today, 1)
  const weekday = WEEKDAYS.indexOf(text)
  if (weekday === -1) return isDateKey(text) ? text : null
  // Always after today: "tuesday" typed on a Tuesday means next week, because "today" says the other.
  const current = new Date(`${today}T00:00:00Z`).getUTCDay()
  return addDays(today, (weekday - current + 7) % 7 || 7)
}

/** Reads a date at the end of a task title. `today` is null while the profile time zone is unknown; nothing is read then. */
export function readTaskTitle(text: string, today: string | null): { title: string; due: TitleDate | null } {
  const whole = text.trim()
  const plain = { title: whole, due: null }
  const match = today ? DATE_AT_END.exec(whole) : null
  if (!today || !match || CHANGES_MEANING.test(match[1])) return plain
  const date = dateFor(match[2], today)
  if (!date) return plain
  let title = match[1]
  // "due by" can match as "by" with "due" left over, so joining words are removed until none is left.
  for (let joining = JOINING_AT_END.exec(title); joining; joining = JOINING_AT_END.exec(title)) {
    if (!joining[1]) return plain
    title = joining[1]
  }
  return { title, due: { date, phrase: whole.slice(title.length).trim() } }
}

export function formatDueDate(date: string, today: string): string {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    .formatToParts(new Date(`${date}T00:00:00Z`))
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? ''
  const full = `${get('weekday')} ${get('day')} ${get('month')} ${get('year')}`
  if (date === today) return `today, ${full}`
  if (date === addDays(today, 1)) return `tomorrow, ${full}`
  return date < today ? `${full} (in the past)` : full
}

// ---------------------------------------------------------------------------
// Keyboard shortcut
// ---------------------------------------------------------------------------

type ShortcutEvent = { key: string; code: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean; repeat: boolean }

/** Cmd+K on a Mac, Ctrl+K elsewhere. On a Mac, Ctrl+K is left alone because it deletes text to the end of the line. */
export function isOpenShortcut(event: ShortcutEvent, isMac: boolean): boolean {
  if (event.altKey || event.shiftKey || event.repeat) return false
  if (isMac ? !event.metaKey || event.ctrlKey : !event.ctrlKey || event.metaKey) return false
  if (event.key.toLowerCase() === 'k') return true
  // Keyboards without Latin letters: use the key's position.
  return event.code === 'KeyK' && !/^[a-z]$/i.test(event.key)
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

export type QuickAddInput =
  | { kind: 'task'; title: string; dueDate: string }
  | { kind: 'note'; title: string; body: string }
  | { kind: 'session'; topic: string; sessionType: string; durationMinutes: string; date: string; time: string }
  | { kind: 'link'; url: string; title: string }

export type QuickAddField = 'title' | 'dueDate' | 'body' | 'topic' | 'sessionType' | 'durationMinutes' | 'date' | 'time' | 'url'
export type QuickAddProblem = { ok: false; field: QuickAddField | null; message: string }
export type QuickAddParsed =
  | { ok: true; kind: 'task'; data: TaskInput }
  | { ok: true; kind: 'note'; data: NoteInput }
  | { ok: true; kind: 'session'; data: SessionInput }
  | { ok: true; kind: 'link'; data: ResourceInput; canonical: CanonicalUrl }

/** A refusal from the database has a code. Without one the reply was lost, and the row may exist. */
export const notSavedMessage = (error: { code?: string } | null) => (error?.code
  ? 'Could not save. Nothing was added; try again.'
  : 'No answer from the database, so this may or may not have been saved. Check before you try again.')
export const signInMessage = (reason: 'signed-out' | 'unavailable') => (reason === 'signed-out'
  ? 'You are signed out. Nothing was added. Sign in from another tab, then try again.'
  : 'Could not check that you are signed in. Nothing was added; try again.')
export const NO_TIME_ZONE = 'Could not read your time zone, so the date might have been wrong. Nothing was added; try again.'
export const NO_ANSWER = 'No answer from the server, so this may or may not have been saved. You may be offline or signed out. Check before you try again.'

export const UNREADABLE = 'Something in the form could not be read.'
const TITLE_LIMITS: Record<AddKind, number> = { task: TASK_LIMITS.title, note: NOTE_LIMITS.title, session: SESSION_LIMITS.topic, link: RESOURCE_LIMITS.title }
const tooLong = (what: string, max: number) => `Keep the ${what} to ${max} characters or fewer.`

function problem(kind: AddKind, issue: { path: PropertyKey[]; code?: string } | undefined): QuickAddProblem {
  const long = issue?.code === 'too_big'
  const field = String(issue?.path[0] ?? '')
  switch (field) {
    case 'title': return { ok: false, field, message: long ? tooLong('title', TITLE_LIMITS[kind]) : 'Enter a title.' }
    case 'topic': return { ok: false, field, message: long ? tooLong('topic', SESSION_LIMITS.topic) : 'Enter a topic.' }
    case 'url': return { ok: false, field, message: long ? tooLong('link', RESOURCE_LIMITS.url) : 'Enter a link.' }
    case 'body': return { ok: false, field, message: tooLong('note', NOTE_LIMITS.body) }
    case 'durationMinutes': return { ok: false, field, message: `Enter whole minutes from ${SESSION_LIMITS.minMinutes} to ${SESSION_LIMITS.maxMinutes}.` }
    case 'dueDate': case 'date': return { ok: false, field, message: 'Enter a valid date.' }
    case 'time': return { ok: false, field, message: 'Enter a valid start time.' }
    case 'sessionType': return { ok: false, field, message: 'Choose a session type.' }
    default: return { ok: false, field: null, message: UNREADABLE }
  }
}

/** Checks what the browser sent. On the server the input can be anything. */
export function readQuickAdd(input: unknown): QuickAddParsed | QuickAddProblem {
  const values = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>

  if (values.kind === 'task') {
    const parsed = taskInputSchema.safeParse({
      title: values.title, dueDate: values.dueDate, dueTime: '', description: '', priority: 'medium', pillar: '', estimatedMinutes: '', repeat: 'none',
    })
    return parsed.success ? { ok: true, kind: 'task', data: parsed.data } : problem('task', parsed.error.issues[0])
  }
  if (values.kind === 'note') {
    const parsed = noteInputSchema.safeParse({ title: values.title, body: values.body, noteType: 'idea', sourceUrl: null })
    return parsed.success ? { ok: true, kind: 'note', data: parsed.data } : problem('note', parsed.error.issues[0])
  }
  if (values.kind === 'session') {
    const parsed = sessionInputSchema.safeParse({
      topic: values.topic, sessionType: values.sessionType, durationMinutes: values.durationMinutes, date: values.date, time: values.time,
      questId: null, resourceId: null, pillar: null, notes: null,
    })
    return parsed.success ? { ok: true, kind: 'session', data: parsed.data } : problem('session', parsed.error.issues[0])
  }
  if (values.kind === 'link') {
    const parsed = resourceInputSchema.safeParse({ url: values.url, title: values.title, resourceType: null, category: null, notes: null })
    if (!parsed.success) return problem('link', parsed.error.issues[0])
    const canonical = canonicalizeUrl(parsed.data.url)
    if (canonical.ok) return { ok: true, kind: 'link', data: parsed.data, canonical: canonical.value }
    return {
      ok: false, field: 'url',
      message: canonical.reason === 'unsupported_scheme' ? 'Only http and https links can be saved.' : 'Enter a full link, starting with https://.',
    }
  }
  return { ok: false, field: null, message: UNREADABLE }
}

/** Where the confirmation's link goes. Learning sessions have no page of their own. */
export function addedLink(kind: AddKind, id: string, title: string): string {
  if (kind === 'session') return '/learning'
  if (kind === 'task') return recordHref('task', id, title, 'todo')
  return recordHref(kind === 'note' ? 'note' : 'resource', id, title, null)
}
