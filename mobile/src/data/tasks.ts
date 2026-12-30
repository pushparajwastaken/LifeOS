// What the Tasks, Home and Planner screens show. No React Native imports.
import type { SupabaseClient } from '@supabase/supabase-js'
import { formatDuration, utcToZonedParts } from '@/features/learning/learning-domain'
import { addDays } from '@/features/planner/planner-domain'
import { getPlannerData } from '@/features/planner/planner-service'
import {
  DUE_GROUP_LABELS, TASK_LIMITS, TASK_PILLARS, TASK_PILLAR_LABELS, TASK_PRIORITIES, TASK_PRIORITY_LABELS, TASK_STATUS_LABELS, groupOpenTasks,
  type TaskFilters, type TaskPillar, type TaskPriority,
} from '@/features/tasks/task-domain'
import { TASK_REPEATS, TASK_REPEAT_LABELS, readRepeat } from '@/features/tasks/task-recurrence'
import { getTasksPageData, type TaskView } from '@/features/tasks/task-service'
import { clock } from './clock'
import { asText, optionsFrom, type FormField } from './form-fields'

export async function loadTasks(client: SupabaseClient, userId: string, filters: TaskFilters) {
  const { timeZone, today } = await clock(client, userId)
  const page = await getTasksPageData(client, userId, filters, timeZone)
  const groups = filters.view === 'open'
    ? groupOpenTasks(page.tasks, today, new Date()).map(({ id, tasks }) => ({ label: DUE_GROUP_LABELS[id], tasks }))
    : page.tasks.length ? [{ label: null, tasks: page.tasks }] : []
  return { ...page, groups, timeZone, today }
}

export async function loadTask(client: SupabaseClient, userId: string, taskId: string) {
  const { timeZone, today } = await clock(client, userId)
  const { data: row, error } = await client.from('tasks').select('id,title,description,status,priority,pillar,due_at,estimated_minutes,recurrence,completed_at,created_at')
    .eq('user_id', userId).eq('id', taskId).maybeSingle()
  if (error) throw error
  if (!row) return { task: null, timeZone, today }
  const due = row.due_at ? utcToZonedParts(row.due_at, timeZone) : null
  const task: TaskView = {
    id: row.id, title: row.title, description: row.description, status: row.status, priority: row.priority, pillar: row.pillar, dueAt: row.due_at, dueDate: due?.date ?? null,
    dueTime: due?.time ?? null, estimatedMinutes: row.estimated_minutes, repeat: readRepeat(row.recurrence), completedAt: row.completed_at, createdAt: row.created_at,
  }
  return { task, timeZone, today }
}

export const isOpen = ({ status }: Pick<TaskView, 'status'>) => status === 'todo' || status === 'in_progress'

/** The website's task form. A time of 23:59 means "no time given" there too. */
export const taskFields = (task?: TaskView): FormField[] => [
  { name: 'title', label: 'Task', required: true, max: TASK_LIMITS.title, placeholder: 'What needs doing?', value: asText(task?.title) },
  { name: 'priority', label: 'Priority', kind: 'choice', options: optionsFrom(TASK_PRIORITIES, TASK_PRIORITY_LABELS), value: task?.priority ?? 'medium' },
  { name: 'pillar', label: 'Pillar', kind: 'choice', options: [{ value: '', label: 'None' }, ...optionsFrom(TASK_PILLARS, TASK_PILLAR_LABELS)], value: asText(task?.pillar) },
  { name: 'dueDate', label: 'Due date', kind: 'date', value: asText(task?.dueDate) },
  { name: 'dueTime', label: 'Due time', kind: 'time', value: task?.dueTime === '23:59' ? '' : asText(task?.dueTime), hint: 'Optional. Without a time, the task is due at the end of the day.' },
  { name: 'estimatedMinutes', label: 'Estimate (minutes)', kind: 'number', max: 4, value: asText(task?.estimatedMinutes) },
  { name: 'repeat', label: 'Repeats', kind: 'choice', options: optionsFrom(TASK_REPEATS, TASK_REPEAT_LABELS), value: task?.repeat ?? 'none', hint: 'Completing a repeating task adds the next one.' },
  { name: 'description', label: 'Notes', kind: 'long', max: TASK_LIMITS.description, value: asText(task?.description) },
]

type Summary = Pick<TaskView, 'priority' | 'dueAt' | 'estimatedMinutes'> & Partial<TaskView>
/** One line about a task: what is worth knowing before opening it. */
export function taskDetail(task: Summary, today: string, timeZone: string): string {
  const day = (iso: string) => new Intl.DateTimeFormat('en-US', { timeZone, month: 'short', day: 'numeric' }).format(new Date(iso))
  const due = task.dueAt ? utcToZonedParts(task.dueAt, timeZone) : null
  const time = due && due.time !== '23:59' && task.dueAt ? ` at ${new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: '2-digit' }).format(new Date(task.dueAt))}` : ''
  const when = due && task.dueAt ? `${due.date === today ? 'Due today' : due.date === addDays(today, 1) ? 'Due tomorrow' : due.date < today ? `Was due ${day(task.dueAt)}` : `Due ${day(task.dueAt)}`}${time}` : null
  return [
    task.status && task.status !== 'todo' ? TASK_STATUS_LABELS[task.status] : null,
    task.priority === 'medium' ? null : `${TASK_PRIORITY_LABELS[task.priority as TaskPriority] ?? task.priority} priority`,
    task.completedAt ? `Completed ${day(task.completedAt)}` : when,
    task.pillar ? TASK_PILLAR_LABELS[task.pillar as TaskPillar] ?? task.pillar : null,
    task.estimatedMinutes ? formatDuration(task.estimatedMinutes) : null,
    task.repeat && task.repeat !== 'none' ? TASK_REPEAT_LABELS[task.repeat] : null,
  ].filter(Boolean).join(', ')
}

/** `date` is null for "today", so an open planner moves on when the day changes. */
export async function loadPlanner(client: SupabaseClient, userId: string, date: string | null) {
  const { timeZone, today } = await clock(client, userId)
  return { ...(await getPlannerData(client, userId, date ?? today, today, timeZone)), today, timeZone }
}
