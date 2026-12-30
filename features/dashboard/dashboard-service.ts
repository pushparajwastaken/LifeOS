import type { createClient } from '@/lib/supabase/server'
import { fetchAllRows } from '@/lib/paging'
import { requireProfile } from '@/lib/profile'
import { OPEN_TASK_STATUSES } from '@/features/tasks/task-status'
import { addDays, countByWeek, distinctDaysByWeek, localDateKey, sumByWeek, weekStartOf } from '@/features/analytics/analytics-domain'
import { countdownLabel, examClock, nextExam } from '@/features/academic/exam-domain'
import { getLocalDateKey, isHabitScheduledOnDate, normalizeHabitSchedule, type HabitCadence, type HabitSchedule, type HabitTrackingType } from '@/features/habits/habit-domain'
import { rankHomeTasks } from './home-tasks'

export { getLocalDateKey } from '@/features/habits/habit-domain'

type DashboardSupabaseClient = Awaited<ReturnType<typeof createClient>>

export const DASHBOARD_PILLAR_IDS = [
  'physical',
  'intellectual',
  'academic',
  'professional',
  'communication',
] as const

export const DASHBOARD_PILLARS = [
  { id: 'physical', label: 'Physical' },
  { id: 'intellectual', label: 'Intellectual' },
  { id: 'academic', label: 'Academic' },
  { id: 'professional', label: 'Professional' },
  { id: 'communication', label: 'Communication' },
] as const

export type DashboardPillarId = (typeof DASHBOARD_PILLAR_IDS)[number]

export type DashboardTask = {
  id: string
  title: string
  status: string
  priority: string
  pillar: string | null
  due_at: string | null
  estimated_minutes: number | null
  created_at: string
}

export type DashboardHabit = {
  id: string
  name: string
  pillar: string
  cadence_type: HabitCadence
  tracking_type: HabitTrackingType
  target_value: number | null
  unit: string | null
  schedule: HabitSchedule
  created_at: string
}

export type DashboardHabitLog = {
  id: string
  habit_id: string
  status: string
  value: number | null
  duration_seconds: number | null
}

export type DashboardGoal = {
  id: string
  title: string
  pillar: string
  ends_on: string
  target_value: number | null
  unit: string | null
}

/** This week so far (Monday to today) next to the whole of last week. Facts only; no score. */
export type WeekPair = { thisWeek: number; lastWeek: number }
export type DashboardWeek = {
  tasksCompleted: WeekPair
  learningMinutes: WeekPair
  learningDays: WeekPair
  workouts: WeekPair
  truncated: boolean
}

export type DashboardData = {
  timeZone: string
  today: string
  dateLabel: string
  tasks: DashboardTask[]
  habits: DashboardHabit[]
  todayHabits: DashboardHabit[]
  habitLogs: DashboardHabitLog[]
  goals: DashboardGoal[]
  /** Reads as one line: "Maths final" + "in 12 days". */
  nextExam: { title: string; countdown: string } | null
  week: DashboardWeek
  hasLoadError: boolean
}

type HabitRow = Omit<DashboardHabit, 'schedule' | 'cadence_type'> & { cadence_type: string; schedule: unknown; created_at: string }
type HabitLogRow = DashboardHabitLog & { created_at: string }
type GoalRow = DashboardGoal & { created_at: string }

const HOME_TASKS = 20
const MAX_ROWS = 10000

export async function getDashboardData(
  supabase: DashboardSupabaseClient,
  userId: string,
  /** The profile's timezone, when the caller has read it. */
  knownTimeZone?: string,
): Promise<DashboardData> {
  const now = new Date()
  const timeZone = knownTimeZone ?? (await requireProfile(supabase, userId)).timeZone
  const today = getLocalDateKey(now, timeZone)
  const dateLabel = new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  }).format(now)

  const thisWeekStart = weekStartOf(today)
  const weeks = [addDays(thisWeekStart, -7), thisWeekStart]
  const since = `${addDays(weeks[0], -1)}T00:00:00Z`

  const [taskResult, habitResult, goalResult, doneResult, sessionResult, workoutResult, examResult] = await Promise.all([
    // Every open task is read: which ones matter most depends on the local date, so the database can't pick them.
    fetchAllRows(() => supabase
      .from('tasks')
      .select('id,title,status,priority,pillar,due_at,estimated_minutes,created_at')
      .eq('user_id', userId)
      .in('status', [...OPEN_TASK_STATUSES]), { max: MAX_ROWS }),
    supabase
      .from('habits')
      .select('id,name,pillar,cadence_type,tracking_type,target_value,unit,schedule,created_at')
      .eq('user_id', userId)
      .eq('active', true)
      .order('created_at', { ascending: true })
      .limit(200),
    supabase
      .from('goals')
      .select('id,title,pillar,ends_on,target_value,unit,created_at')
      .eq('user_id', userId)
      .eq('status', 'active')
      .order('ends_on', { ascending: true })
      .limit(8),
    fetchAllRows(() => supabase
      .from('tasks')
      .select('completed_at')
      .eq('user_id', userId)
      .eq('status', 'done')
      .gte('completed_at', since), { max: MAX_ROWS }),
    fetchAllRows(() => supabase
      .from('active_learning_sessions')
      .select('started_at,duration_minutes')
      .eq('user_id', userId)
      .gte('started_at', since), { max: MAX_ROWS }),
    fetchAllRows(() => supabase
      .from('workouts')
      .select('performed_at')
      .eq('user_id', userId)
      .eq('rest_day', false)
      .gte('performed_at', since), { max: MAX_ROWS }),
    // More than one, because an exam earlier today is already over.
    supabase
      .from('exams')
      .select('title,exam_date,exam_time')
      .eq('user_id', userId)
      .gte('exam_date', today)
      .order('exam_date', { ascending: true })
      .limit(50),
  ])

  const upcomingExam = nextExam((examResult.data ?? []) as Array<{ title: string; exam_date: string; exam_time: string | null }>, examClock(now, timeZone))

  const local = (iso: string) => localDateKey(iso, timeZone)
  const doneDates = ((doneResult.data ?? []) as Array<{ completed_at: string | null }>).flatMap((row) => (row.completed_at ? [local(row.completed_at)] : []))
  const sessionRows = ((sessionResult.data ?? []) as Array<{ started_at: string; duration_minutes: number }>).map((row) => ({ date: local(row.started_at), value: row.duration_minutes }))
  const pair = ([lastWeek, thisWeek]: number[]): WeekPair => ({ thisWeek, lastWeek })
  const week: DashboardWeek = {
    tasksCompleted: pair(countByWeek(doneDates, weeks, today)),
    learningMinutes: pair(sumByWeek(sessionRows, weeks, today)),
    learningDays: pair(distinctDaysByWeek(sessionRows.map((row) => row.date), weeks, today)),
    workouts: pair(countByWeek(((workoutResult.data ?? []) as Array<{ performed_at: string }>).map((row) => local(row.performed_at)), weeks, today)),
    truncated: [doneResult, sessionResult, workoutResult].some((result) => result.truncated),
  }

  const tasks = rankHomeTasks(taskResult.data as DashboardTask[], { now, timeZone, limit: HOME_TASKS })

  const habitRows = (habitResult.data ?? []) as unknown as HabitRow[]
  const habits: DashboardHabit[] = habitRows.map((row) => ({
    id: row.id,
    name: row.name,
    pillar: row.pillar,
    cadence_type: ['daily', 'weekly', 'custom'].includes(row.cadence_type) ? row.cadence_type as HabitCadence : 'custom',
    tracking_type: ['boolean', 'numeric', 'duration'].includes(row.tracking_type) ? row.tracking_type as HabitTrackingType : 'boolean',
    target_value: row.target_value === null ? null : Number(row.target_value),
    unit: row.unit,
    schedule: normalizeHabitSchedule(row.schedule, row.cadence_type, row.created_at, timeZone),
    created_at: row.created_at,
  }))
  const todayHabits = habits.filter((habit) => isHabitScheduledOnDate(habit, today))
  const goalRows = (goalResult.data ?? []) as GoalRow[]
  const goals = goalRows.map(({ id, title, pillar, ends_on, target_value, unit }) => ({
    id,
    title,
    pillar,
    ends_on,
    target_value,
    unit,
  }))

  let habitLogs: DashboardHabitLog[] = []
  let habitLogError = false

  if (todayHabits.length > 0) {
    const { data, error } = await supabase
      .from('habit_logs')
      .select('id,habit_id,status,value,duration_seconds,created_at')
      .eq('user_id', userId)
      .eq('log_date', today)
      .in('habit_id', todayHabits.map(({ id }) => id))
      .order('created_at', { ascending: false })

    habitLogError = Boolean(error)
    habitLogs = ((data ?? []) as HabitLogRow[]).map(({ id, habit_id, status, value, duration_seconds }) => ({
      id,
      habit_id,
      status,
      value,
      duration_seconds,
    }))
  }

  return {
    timeZone,
    today,
    dateLabel,
    tasks,
    habits,
    todayHabits,
    habitLogs,
    goals,
    nextExam: upcomingExam ? { title: upcomingExam.title, countdown: countdownLabel(upcomingExam.exam_date, today) } : null,
    week,
    hasLoadError: Boolean(
      taskResult.error || habitResult.error || goalResult.error || habitLogError || doneResult.error || sessionResult.error || workoutResult.error || examResult.error,
    ),
  }
}
