import { useRouter } from 'expo-router'
import { View } from 'react-native'
import { formatMinutes } from '@/features/analytics/analytics-domain'
import { getDashboardData, type DashboardTask } from '@/features/dashboard/dashboard-service'
import { firstName, greetingFor } from '@/features/dashboard/home-greeting'
import { formatDateKey } from '@/features/habits/habit-domain'
import { plural } from '@/features/pillars/pillar-domain'
import { resolveNotice } from '@/features/quests/quest-notices'
import { createTaskPageAction, setTaskStatusAction } from '@/features/tasks/task-actions'
import { habitNotice } from '../data/habits'
import { taskDetail, taskFields } from '../data/tasks'
import { Body, Button, Heading, LinkRow, Notice } from '../ui/controls'
import { Fold, Form } from '../ui/form'
import { HabitCheckIn } from '../ui/habit-check-in'
import { Page } from '../ui/page'
import { TaskLine } from '../ui/task-line'
import { useSection } from '../ui/use-section'

const homeNotice = (code: string) => resolveNotice(code) ?? habitNotice(code)
const HABITS_SHOWN = 5

export default function Home() {
  const router = useRouter()
  const section = useSection(getDashboardData, homeNotice)
  const { data, busy, run } = section
  if (!data) return <Page title="Home" section={section}>{null}</Page>

  const { today, timeZone, week } = data
  const name = firstName(data.profileName && data.profileName !== 'Your space' ? data.profileName : '')
  const greeting = greetingFor(new Date(), timeZone)
  const focus = data.tasks.find(({ status }) => status === 'in_progress') ?? data.tasks[0]
  const next = data.tasks.filter((task) => task !== focus).slice(0, 4)
  const detail = (task: DashboardTask) => taskDetail({ status: task.status, priority: task.priority, dueAt: task.due_at, estimatedMinutes: task.estimated_minutes }, today, timeZone)
  const complete = (taskId: string) => void run(setTaskStatusAction, { taskId, intent: 'complete' })
  const openTask = (taskId: string) => router.push({ pathname: '/tasks/[taskId]', params: { taskId } })

  return (
    <Page title="Home" section={section}>
      <Heading>{`${greeting.charAt(0).toUpperCase()}${greeting.slice(1)}${name ? `, ${name}` : ''}`}</Heading>
      <Body muted>{data.dateLabel}. This week: {plural(week.tasksCompleted.thisWeek, 'task')} done, {plural(week.workouts.thisWeek, 'workout')}, {formatMinutes(week.learningMinutes.thisWeek)} learning.</Body>
      {data.hasLoadError ? <Notice tone="error" text="Some of your records could not be read." /> : null}
      <View>
        <LinkRow title="Search" onPress={() => router.push('/search')} />
        <LinkRow title="Quick add" detail="Task, note, learning session or link" onPress={() => router.push('/add')} />
      </View>

      <View style={{ gap: 10 }}>
        <Heading>Now</Heading>
        {focus ? (
          <>
            <LinkRow title={focus.title} detail={detail(focus) || undefined} onPress={() => openTask(focus.id)} />
            <Button label="Mark done" hint={focus.title} disabled={busy} onPress={() => complete(focus.id)} />
          </>
        ) : <Body muted>Nothing waiting.</Body>}
      </View>
      <View>
        <Heading>Next</Heading>
        {next.length ? next.map((task) => <TaskLine key={task.id} title={task.title} detail={detail(task)} busy={busy} onCheck={() => complete(task.id)} onOpen={() => openTask(task.id)} />) : <Body muted>Nothing else is queued.</Body>}
      </View>
      <Fold label="Add task"><Form fields={taskFields()} action={createTaskPageAction} submit="Add task" run={run} busy={busy} /></Fold>

      <View style={{ gap: 12 }}>
        <Heading>Habits today</Heading>
        {data.todayHabits.length === 0 ? <Body muted>No habits scheduled today.</Body> : null}
        {data.todayHabits.slice(0, HABITS_SHOWN).map((habit) => {
          const log = data.habitLogs.find(({ habit_id }) => habit_id === habit.id)
          return (
            <View key={habit.id} style={{ gap: 8 }}>
              <LinkRow title={habit.name} onPress={() => router.push({ pathname: '/habits/[habitId]', params: { habitId: habit.id } })} />
              <HabitCheckIn key={log ? `${log.status}:${log.value}:${log.duration_seconds}` : 'open'} habit={habit} log={log} date={today} origin="overview" busy={busy} run={run} />
            </View>
          )
        })}
        {data.todayHabits.length > HABITS_SHOWN ? <Body muted>{data.todayHabits.length - HABITS_SHOWN} more in Habits</Body> : null}
      </View>
      {data.goals.length ? (
        <View>
          <Heading>Goals</Heading>
          {data.goals.slice(0, 3).map(({ id, title, ends_on: ends }) => (
            <LinkRow key={id} title={title} detail={`Ends ${formatDateKey(ends)}`} onPress={() => router.push({ pathname: '/goals/[goalId]', params: { goalId: id } })} />
          ))}
        </View>
      ) : null}
    </Page>
  )
}
