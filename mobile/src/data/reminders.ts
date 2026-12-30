// What to remind about in the coming week, from the phone's own data. No React Native imports.
import type { SupabaseClient } from '@supabase/supabase-js'
import { addDateDays, isHabitEnded, isHabitScheduledOnDate } from '@/features/habits/habit-domain'
import { getHabitManagementData, type HabitManagementData } from '@/features/habits/habit-service'
import { utcToZonedParts, zonedLocalToUtcIso } from '@/features/learning/learning-domain'
import { OPEN_TASK_STATUSES } from '@/features/tasks/task-status'

export type Reminder = { id: string; title: string; body: string; at: number; page: string }
type DueTask = { id: string; title: string; due_at: string }

const DAYS = 7
/** Android allows an app 500 alarms. Reminders are planned again on every change, so the nearest ones are enough. */
const MOST = 100
const MORNING = '09:00'
/** How the website saves "no time given". */
const NO_TIME = '23:59'

export function planReminders({ tasks, habits, logs, timeZone, today }: Pick<HabitManagementData, 'habits' | 'logs' | 'timeZone' | 'today'> & { tasks: readonly DueTask[] }, now: Date): Reminder[] {
  const days = Array.from({ length: DAYS }, (_, index) => addDateDays(today, index))
  const at = (date: string, time: string) => Date.parse(zonedLocalToUtcIso(date, time, timeZone))
  const due = tasks.map((task) => ({ ...task, ...utcToZonedParts(task.due_at, timeZone) }))
  const logged = new Set(logs.filter(({ log_date: date }) => date === today).map(({ habit_id: id }) => id))

  const timed = due.filter(({ date, time }) => time !== NO_TIME && days.includes(date))
    .map(({ id, title, due_at: dueAt }): Reminder => ({ id: `task-${id}`, title: 'Task due now', body: title, at: Date.parse(dueAt), page: `/tasks/${id}` }))
  const mornings = days.flatMap((date): Reminder[] => {
    const titles = due.filter((task) => task.date === date && task.time === NO_TIME).map(({ title }) => title)
    const more = titles.length - 3
    return titles.length ? [{ id: `day-${date}`, title: titles.length === 1 ? '1 task due today' : `${titles.length} tasks due today`, body: `${titles.slice(0, 3).join(', ')}${more > 0 ? ` and ${more} more` : ''}`, at: at(date, MORNING), page: '/tasks' }] : []
  })
  const habitTimes = habits.filter((habit) => habit.active && habit.schedule.timeOfDay && !isHabitEnded(habit, today))
    .flatMap((habit) => days.filter((date) => isHabitScheduledOnDate(habit, date) && !(date === today && logged.has(habit.id)))
      .map((date): Reminder => ({ id: `habit-${habit.id}-${date}`, title: habit.name, body: 'Planned for now.', at: at(date, habit.schedule.timeOfDay), page: `/habits/${habit.id}` })))

  return [...timed, ...mornings, ...habitTimes].filter((reminder) => reminder.at > now.getTime()).sort((a, b) => a.at - b.at || a.id.localeCompare(b.id)).slice(0, MOST)
}

/** Throws when the data can't be read, so reminders already set are kept. */
export async function loadReminders(client: SupabaseClient, userId: string, now = new Date()): Promise<Reminder[]> {
  const [habits, tasks] = await Promise.all([
    getHabitManagementData(client, userId),
    client.from('tasks').select('id,title,due_at').eq('user_id', userId).in('status', [...OPEN_TASK_STATUSES])
      .gte('due_at', now.toISOString()).lte('due_at', new Date(now.getTime() + (DAYS + 1) * 86_400_000).toISOString()).order('due_at', { ascending: true }).limit(500),
  ])
  if (tasks.error) throw tasks.error
  if (habits.hasLoadError) throw new Error('The habits could not be read.')
  return planReminders({ ...habits, tasks: (tasks.data ?? []) as DueTask[] }, now)
}
