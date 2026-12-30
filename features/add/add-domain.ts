// Word rules for the Add box: what someone typed becomes a to-do, an exam, a habit or a note. Fixed rules, always
// shown before saving. Pure TypeScript (node:test loads it).
import { z } from 'zod'
import { matchSubject } from '../academic/subject-match.ts'
import { dateKey } from '../pillars/pillar-domain.ts'
import { formatDueDate, readTaskTitle } from '../quick-add/quick-add-domain.ts'

export const ADD_KINDS = ['todo', 'exam', 'habit', 'note'] as const
export type AddItemKind = (typeof ADD_KINDS)[number]
export const ADD_KIND_LABELS: Record<AddItemKind, string> = { todo: 'To-do', exam: 'Exam', habit: 'Habit', note: 'Note' }

export type AddItem = { kind: AddItemKind; title: string; date: string | null; subjectId: string | null }

/** Checks what the browser sent. Each kind's own schema then checks its title. */
export const addItemSchema = z.object({
  kind: z.enum(ADD_KINDS),
  title: z.string().trim(),
  date: dateKey.nullable(),
  subjectId: z.string().uuid().nullable(),
})

export const EMPTY_TITLE = 'Type something first.'
export const EXAM_NEEDS_DATE = 'When is it? Add a day at the end, like “12 january”.'

const EVERY_DAY = /^(.*\S)\s+(?:every ?day|daily)$/i
const EXAM_ANYWHERE = /(?<![\p{L}\p{N}])(?:exam|midterm)s?(?![\p{L}\p{N}])/iu
const EXAM_AT_END = /(?<![\p{L}\p{N}])(?:finals?|test|quiz)$/iu
const PREPARING = /^(?:study|revise|prepare|practi[sc]e)\b/i

/** "Maths final" is an exam; "Study for maths test" is work to do for one. */
function looksLikeExam(title: string): boolean {
  const found = EXAM_ANYWHERE.exec(title) ?? EXAM_AT_END.exec(title)
  return found !== null && !PREPARING.test(title) && !/\bfor\b/i.test(title.slice(0, found.index))
}

/** `today` is null while the time zone is unknown; no date is read then. `chosen` is a kind picked by hand. */
export function readAdd(text: string, today: string | null, subjects: readonly { id: string; name: string }[], chosen: AddItemKind | null = null): AddItem {
  const whole = text.trim()
  const everyDay = EVERY_DAY.exec(whole)
  const { title, due } = readTaskTitle(whole, today)
  const kind = chosen ?? (everyDay ? 'habit' : looksLikeExam(title) ? 'exam' : 'todo')
  if (kind === 'habit') return { kind, title: everyDay?.[1] ?? whole, date: null, subjectId: null }
  const subjectId = matchSubject(whole, subjects)?.id ?? null
  if (kind === 'note') return { kind, title: whole, date: null, subjectId }
  return { kind, title, date: due?.date ?? null, subjectId }
}

/** What will be saved besides the title, in words: "Due tomorrow, Wednesday 30 December 2026 · Biology". */
export function describeAdd(item: AddItem, today: string | null, subjects: readonly { id: string; name: string }[]): string {
  const date = item.date && today ? formatDueDate(item.date, today) : null
  const when = {
    todo: date ? `Due ${date}` : 'No due date',
    exam: date ? `On ${date}` : 'Add a day at the end, like “12 january”',
    habit: 'Every day, starting today',
    note: '',
  }[item.kind]
  return [when, subjects.find((subject) => subject.id === item.subjectId)?.name].filter(Boolean).join(' · ')
}
