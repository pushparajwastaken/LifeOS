import type { SupabaseClient } from '@supabase/supabase-js'
import { useRouter } from 'expo-router'
import { useCallback, useState } from 'react'
import { View } from 'react-native'
import { formatDateKey } from '@/features/habits/habit-domain'
import { formatDuration } from '@/features/learning/learning-domain'
import { planTaskAction, saveDailyReviewAction } from '@/features/planner/planner-actions'
import { PLANNER_LIMITS, REVIEW_PROMPTS, addDays, plannedLoad, type PlanIntent } from '@/features/planner/planner-domain'
import type { PlannerTask } from '@/features/planner/planner-service'
import { createTaskPageAction, setTaskStatusAction } from '@/features/tasks/task-actions'
import { TASK_LIMITS } from '@/features/tasks/task-domain'
import { loadPlanner, taskDetail } from '../data/tasks'
import { Body, Button, Heading, LinkRow, Notice } from '../ui/controls'
import { Fold, Form } from '../ui/form'
import { Page } from '../ui/page'
import { TaskLine } from '../ui/task-line'
import { useSection } from '../ui/use-section'

const HABIT_STATUS: Record<string, string> = { completed: 'Done', complete: 'Done', partial: 'Partly done', skipped: 'Skipped', rest: 'Rest day' }

export default function Planner() {
  const router = useRouter()
  const [chosen, setChosen] = useState<string | null>(null)
  const load = useCallback((client: SupabaseClient, userId: string) => loadPlanner(client, userId, chosen), [chosen])
  const section = useSection(load)
  const { data, busy, run } = section
  if (!data) return <Page title="Planner" section={section}>{null}</Page>

  const { date, today, timeZone } = data
  const total = plannedLoad(data.planned)
  const learned = data.sessions.reduce((sum, { minutes }) => sum + minutes, 0)
  const go = (days: number) => { const next = addDays(date, days); setChosen(next === today ? null : next) }
  const plan = (task: PlannerTask, intent: PlanIntent) => void run(planTaskAction, { taskId: task.id, intent, date, expectedDue: task.dueAt ?? '' })
  const open = (task: PlannerTask) => router.push({ pathname: '/tasks/[taskId]', params: { taskId: task.id } })
  const line = (task: PlannerTask, moves: Array<[string, PlanIntent]>) => (
    <View key={task.id} style={{ gap: 8 }}>
      <TaskLine title={task.title} detail={taskDetail(task, today, timeZone)} busy={busy} onOpen={() => open(task)} onCheck={() => void run(setTaskStatusAction, { taskId: task.id, intent: 'complete' })} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{moves.map(([label, intent]) => <Button key={intent} plain label={label} hint={task.title} disabled={busy} onPress={() => plan(task, intent)} />)}</View>
    </View>
  )

  return (
    <Page title="Planner" section={section}>
      <Heading>{formatDateKey(date, { weekday: 'long', month: 'long', day: 'numeric' })}</Heading>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Button plain label="Previous day" onPress={() => go(-1)} />
        {date !== today ? <Button plain label="Today" onPress={() => setChosen(null)} /> : null}
        <Button plain label="Next day" onPress={() => go(1)} />
      </View>
      {data.hasLoadError ? <Notice tone="error" text="Part of this day could not be read." /> : null}
      <Body>{data.planned.length} planned{total.minutes ? `, about ${formatDuration(total.minutes)}` : ''}{total.minutes && total.unestimated ? ` (${total.unestimated} without an estimate)` : ''}</Body>
      {data.previousIntention ? <Body>Yesterday you intended: {data.previousIntention}</Body> : null}

      {data.overdue.length ? <View style={{ gap: 8 }}><Heading>Carried over</Heading>{data.overdue.map((task) => line(task, [['Plan for today', 'plan'], ['Unschedule', 'unplan']]))}</View> : null}
      <View style={{ gap: 8 }}>
        <Heading>Planned</Heading>
        {data.planned.length ? data.planned.map((task) => line(task, [['Move to next day', 'next_day'], ['Unschedule', 'unplan']])) : <Body muted>{date < today ? 'Nothing was planned for this day.' : 'Nothing planned yet.'}</Body>}
      </View>
      {date >= today ? (
        <Fold label="Add a task for this day">
          <Form key={date} fields={[{ name: 'title', label: 'Task', required: true, max: TASK_LIMITS.title }, { name: 'estimatedMinutes', label: 'Estimate (minutes)', kind: 'number', max: 4 }]}
            hidden={{ dueDate: date, priority: 'medium' }} action={createTaskPageAction} submit="Add task" run={run} busy={busy} />
        </Fold>
      ) : null}
      {date >= today && data.backlog.length ? (
        <View style={{ gap: 8 }}>
          <Heading>From your backlog</Heading>
          {data.backlog.map((task) => line(task, [['Plan for this day', 'plan']]))}
          {data.backlogTotal > data.backlog.length ? <Body muted>{data.backlogTotal - data.backlog.length} more in Tasks</Body> : null}
        </View>
      ) : null}
      {data.completed.length ? <View><Heading>Done this day</Heading>{data.completed.map((task) => <LinkRow key={task.id} title={task.title} onPress={() => open(task)} />)}</View> : null}

      <View>
        <Heading>Habits this day</Heading>
        {data.habits.length ? data.habits.map((habit) => (
          <LinkRow key={habit.id} title={habit.name} detail={habit.status ? HABIT_STATUS[habit.status] ?? 'Logged' : date < today ? 'Not logged' : 'To do'}
            onPress={() => router.push({ pathname: '/habits/[habitId]', params: { habitId: habit.id } })} />
        )) : <Body muted>No habits are scheduled for this day.</Body>}
      </View>
      <View style={{ gap: 6 }}>
        <Heading>{learned ? `${formatDuration(learned)} of learning` : 'No learning logged'}</Heading>
        {data.sessions.map(({ id, label, minutes }) => <Body key={id}>{label}: {formatDuration(minutes)}</Body>)}
        {data.questTargets.map(({ id, title, minutes, target }) => <Body key={id}>{title}: {formatDuration(minutes)} of {formatDuration(target)} this week</Body>)}
      </View>

      <Heading>Daily review</Heading>
      {date > today ? <Body muted>You can write the review for this day when it arrives.</Body> : (
        <Form key={`review-${date}`} fields={REVIEW_PROMPTS.map(({ field, label }) => ({ name: field, label, kind: 'long', max: PLANNER_LIMITS.reviewField, value: data.review?.[field] ?? '' }))}
          hidden={{ date }} action={saveDailyReviewAction} submit="Save review" run={run} busy={busy} />
      )}
    </Page>
  )
}
