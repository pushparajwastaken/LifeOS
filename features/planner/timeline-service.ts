import type { createClient } from '@/lib/supabase/server'
import { fetchAllRows } from '@/lib/paging'
import { utcToZonedParts } from '@/features/learning/learning-domain'
import { addDays } from './planner-domain'
import { BLOCK_LIMITS, blockOccurrences, dayWindow, occursOn, type PlanBlock, type TimeSpan } from './timeline-domain'

type Supabase = Awaited<ReturnType<typeof createClient>>

export const BLOCK_COLUMNS = 'id,title,block_date,start_time,duration_minutes,subject_id,task_id,repeat_days,repeat_until,skipped_dates'

export type BlockRow = {
  id: string
  title: string
  block_date: string
  start_time: string
  duration_minutes: number
  subject_id: string | null
  task_id: string | null
  repeat_days: number[] | null
  repeat_until: string | null
  skipped_dates: string[]
}

export function toBlock(row: BlockRow): PlanBlock {
  return {
    id: row.id, title: row.title, date: row.block_date, time: row.start_time.slice(0, 5), minutes: row.duration_minutes,
    subjectId: row.subject_id, taskId: row.task_id, repeatDays: row.repeat_days, repeatUntil: row.repeat_until, skippedDates: row.skipped_dates,
  }
}

export type TimelineItem = TimeSpan & {
  key: string
  kind: 'block' | 'task' | 'session'
  title: string
  /** Names of what the item belongs to, for example its subject. */
  details: string[]
  /** Null for a task without an estimate: it has a time but no length. */
  minutes: number | null
  done: boolean
  /** For a block: its id, the day this occurrence starts on, and its repeat. */
  block: PlanBlock | null
  date: string | null
}

export type TimelineOption = { id: string; name: string }

export type TimelineData = {
  date: string
  items: TimelineItem[]
  /** Series that would be on this day, but it was skipped. */
  skipped: PlanBlock[]
  editing: PlanBlock | null
  editingMissing: boolean
  subjects: TimelineOption[]
  tasks: TimelineOption[]
  hasLoadError: boolean
}

type TaskRow = { id: string; title: string; status: string; due_at: string; estimated_minutes: number | null }
type SessionRow = { id: string; topic: string | null; quest_id: string | null; subject_id: string | null; started_at: string; duration_minutes: number }

const MINUTE = 60_000
const OPEN = ['todo', 'in_progress']
const NONE = Promise.resolve({ data: null, error: null })

/** One day of planned blocks, tasks with a time and learning sessions. `blockId` is the block being edited, if any. */
export async function getTimelineData(supabase: Supabase, userId: string, date: string, timeZone: string, blockId: string | null): Promise<TimelineData> {
  const day = dayWindow(date, timeZone)
  // An item can start up to its longest length before the day and still reach into it.
  const earliest = new Date(day.startMs - BLOCK_LIMITS.maxMinutes * MINUTE).toISOString()
  const dayEnd = new Date(day.endMs).toISOString()
  const blocks = () => supabase.from('plan_blocks').select(BLOCK_COLUMNS).eq('user_id', userId)

  const [singleResult, seriesResult, editingResult, taskResult, sessionResult, subjectResult, optionResult, questResult] = await Promise.all([
    fetchAllRows(() => blocks().is('repeat_days', null).gte('block_date', addDays(date, -2)).lte('block_date', date), { max: 1000 }),
    fetchAllRows(() => blocks().not('repeat_days', 'is', null).lte('block_date', date), { max: 5000 }),
    blockId ? blocks().eq('id', blockId).maybeSingle() : NONE,
    fetchAllRows(() => supabase.from('tasks').select('id,title,status,due_at,estimated_minutes').eq('user_id', userId).in('status', [...OPEN, 'done']).gte('due_at', earliest).lt('due_at', dayEnd), { max: 1000 }),
    fetchAllRows(() => supabase.from('active_learning_sessions').select('id,topic,quest_id,subject_id,started_at,duration_minutes').eq('user_id', userId).gte('started_at', earliest).lt('started_at', dayEnd), { max: 1000 }),
    supabase.from('subjects').select('id,name').eq('user_id', userId).order('name', { ascending: true }).limit(500),
    supabase.from('tasks').select('id,title').eq('user_id', userId).in('status', OPEN).order('created_at', { ascending: false }).limit(300),
    supabase.from('side_quests').select('id,title').eq('user_id', userId).limit(500),
  ])

  const allBlocks = ([...singleResult.data, ...seriesResult.data] as BlockRow[]).map(toBlock)
  const editing = editingResult.data ? toBlock(editingResult.data as BlockRow) : null
  const occurrences = blockOccurrences(allBlocks, date, timeZone)

  // Linked tasks can be finished, or too old for the list of open ones.
  const openTasks = ((optionResult.data ?? []) as Array<{ id: string; title: string }>).map((row) => ({ id: row.id, name: row.title }))
  const missing = [...new Set([...occurrences.map(({ block }) => block.taskId), editing?.taskId])].filter((id): id is string => Boolean(id) && !openTasks.some((task) => task.id === id))
  const linkedResult = missing.length > 0 ? await supabase.from('tasks').select('id,title').eq('user_id', userId).in('id', missing) : await NONE
  const linkedTasks = ((linkedResult.data ?? []) as Array<{ id: string; title: string }>).map((row) => ({ id: row.id, name: row.title }))

  const subjects = (subjectResult.data ?? []) as TimelineOption[]
  const subjectNames = new Map(subjects.map((subject) => [subject.id, subject.name]))
  const taskNames = new Map([...openTasks, ...linkedTasks].map((task) => [task.id, task.name]))
  const questNames = new Map(((questResult.data ?? []) as Array<{ id: string; title: string }>).map((quest) => [quest.id, quest.title]))
  const named = (title: string, ...names: Array<string | null | undefined>) => names.filter((name): name is string => Boolean(name) && name !== title)

  const items: TimelineItem[] = [
    ...occurrences.map(({ block, date: startDate, startMs, endMs }) => ({
      key: `block-${block.id}-${startDate}`, kind: 'block' as const, title: block.title, minutes: block.minutes, done: false, block, date: startDate, startMs, endMs,
      details: named(block.title, block.subjectId && subjectNames.get(block.subjectId), block.taskId && taskNames.get(block.taskId)),
    })),
    ...(taskResult.data as TaskRow[])
      // 23:59 is how a due date without a time is saved.
      .filter((row) => utcToZonedParts(row.due_at, timeZone).time !== '23:59')
      .map((row) => {
        const startMs = Date.parse(row.due_at)
        return {
          key: `task-${row.id}`, kind: 'task' as const, title: row.title, details: [], minutes: row.estimated_minutes, done: row.status === 'done', block: null, date: null,
          startMs, endMs: startMs + (row.estimated_minutes ?? 1) * MINUTE,
        }
      }),
    ...(sessionResult.data as SessionRow[]).map((row) => {
      const startMs = Date.parse(row.started_at)
      const subject = row.subject_id ? subjectNames.get(row.subject_id) : null
      const quest = row.quest_id ? questNames.get(row.quest_id) : null
      const title = row.topic || quest || subject || 'Learning session'
      return {
        key: `session-${row.id}`, kind: 'session' as const, title, details: named(title, subject, quest), minutes: row.duration_minutes, done: true, block: null, date: null,
        startMs, endMs: startMs + row.duration_minutes * MINUTE,
      }
    }),
  ].filter((item) => item.startMs < day.endMs && item.endMs > day.startMs)

  return {
    date,
    items,
    skipped: allBlocks.filter((block) => block.skippedDates.includes(date) && occursOn({ ...block, skippedDates: [] }, date)),
    editing,
    editingMissing: blockId !== null && !editing && !editingResult.error,
    subjects,
    tasks: [...linkedTasks.filter((task) => task.id === editing?.taskId), ...openTasks],
    hasLoadError: [singleResult, seriesResult, editingResult, taskResult, sessionResult, subjectResult, optionResult, questResult, linkedResult].some((result) => Boolean(result.error)),
  }
}
