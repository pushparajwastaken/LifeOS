import { useLocalSearchParams, useRouter } from 'expo-router'
import { useCallback, useState } from 'react'
import { Alert, View } from 'react-native'
import { archiveHabitAction, restoreHabitAction, saveHabitCheckInAction } from '@/features/habits/habit-actions'
import {
  FAILURE_REASONS, WEEKDAYS, displayHabitLogNote, formatDateKey, getCommonFailureInsight, getFailureReasonLabel, getRelatedHabitObservation, addDateDays,
  isHabitEnded, isHabitScheduledOnDate, parseHabitReflection, type Habit, type HabitLog,
} from '@/features/habits/habit-domain'
import { getHabitDetailData } from '@/features/habits/habit-service'
import type { SupabaseClient } from '@supabase/supabase-js'
import { habitNotice, habitTotals, loggedAmount, reflectionDays } from '../../data/habits'
import { Body, Button, Choices, Field, Heading, LinkRow, Notice } from '../../ui/controls'
import { HabitCheckIn } from '../../ui/habit-check-in'
import { Page } from '../../ui/page'
import { useSection } from '../../ui/use-section'

const day = (date: string) => formatDateKey(date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
const HISTORY_STEP = 20

export default function HabitPage() {
  const router = useRouter()
  const { habitId } = useLocalSearchParams<{ habitId: string }>()
  const load = useCallback(async (client: SupabaseClient, userId: string) => ({ found: await getHabitDetailData(client, userId, habitId) }), [habitId])
  const section = useSection(load, habitNotice)
  const { data: answer, busy, run } = section
  const [shown, setShown] = useState(HISTORY_STEP)
  const found = answer?.found
  if (!found) return <Page title="Habit" section={section}>{answer ? <Body>This habit is no longer here.</Body> : null}</Page>

  const { habit, data } = found
  const { behavior, daysOfWeek, timeOfDay, location, startDate, endDate } = habit.schedule
  const logs = data.logs.filter((log) => log.habit_id === habit.id)
  const todayLog = logs.find((log) => log.log_date === data.today)
  const totals = habitTotals(habit, logs, data.today)
  const barrier = getCommonFailureInsight(logs)
  const running = habit.active && !isHabitEnded(habit, data.today)
  const days = daysOfWeek.length === 7 ? 'Every day' : WEEKDAYS.filter(({ value }) => daysOfWeek.includes(value)).map(({ short }) => short).join(', ')
  const design: Array<[string, string | undefined]> = [
    ['Becoming', behavior.identity], ['Cue', behavior.cue], ['Craving', behavior.craving], ['Routine', behavior.routine], ['Reward', behavior.reward],
    ['After', data.relatedHabits.find(({ id }) => id === behavior.stackAfterHabitId)?.name], ['Two-minute version', behavior.twoMinuteVersion],
    ['Smallest acceptable completion', behavior.smallestCompletion], ['Prepare', behavior.environmentPrep], ['Friction', behavior.friction], ['Change', behavior.environmentChange],
    ['Make it obvious', behavior.obvious], ['Make it attractive', behavior.attractive], ['Make it easy', behavior.easy], ['Make it satisfying', behavior.satisfying],
    ['Keystone', behavior.isKeystone ? 'Marked by you as potentially supportive' : ''],
  ]
  const related = data.relatedHabits.filter(({ id }) => behavior.relatedHabitIds.includes(id))
  const askToArchive = () => Alert.alert('Archive this habit?', 'Future check-ins stop. Saved history and reflections stay available.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Archive', onPress: () => void run(archiveHabitAction, { habitId: habit.id }) },
  ])

  return (
    <Page title={habit.name} section={section}>
      {data.hasLoadError ? <Notice tone="error" text="Some related or older records could not be read." /> : null}
      {habit.description?.trim() ? <Body>{habit.description.trim()}</Body> : null}
      <Body muted>{[running ? null : habit.active ? 'Ended' : 'Archived', days, timeOfDay, location, `Started ${day(startDate)}`, endDate ? `Ends ${day(endDate)}` : null].filter(Boolean).join(', ')}</Body>
      <Body>Current streak {totals.current}, longest {totals.longest}. {totals.month.completed} of {totals.month.opportunities} scheduled days done in the last 30.</Body>

      {running && isHabitScheduledOnDate(habit, data.today) ? (
        <View style={{ gap: 10 }}>
          <Heading>{'Today’s check-in'}</Heading>
          <HabitCheckIn key={todayLog?.updated_at ?? 'open'} habit={habit} log={todayLog} date={data.today} origin="detail" busy={busy} run={run} />
        </View>
      ) : running ? <Body>Not scheduled today.</Body> : null}

      {design.some(([, text]) => text) ? (
        <View style={{ gap: 6 }}>
          <Heading>Habit design</Heading>
          {design.map(([label, text]) => (text ? <Body key={label}>{label}: {text}</Body> : null))}
        </View>
      ) : null}

      <Button plain label="Edit habit design" onPress={() => router.push({ pathname: '/habits/edit', params: { habitId: habit.id } })} />
      {habit.active ? <Button plain label="Archive habit" disabled={busy} onPress={askToArchive} /> : <Button label="Restore habit" disabled={busy} onPress={() => void run(restoreHabitAction, { habitId: habit.id })} />}

      {related.length ? (
        <View>
          <Heading>Related habits</Heading>
          {related.map(({ id, name, active }) => (
            <LinkRow key={id} title={active ? name : `${name} (archived)`} onPress={() => router.push({ pathname: '/habits/[habitId]', params: { habitId: id } })}
              detail={getRelatedHabitObservation(habit.id, id, data.habits, data.logs, addDateDays(data.today, -89), data.today) ?? 'More shared days are needed before a pattern is shown.'} />
          ))}
        </View>
      ) : null}

      {running ? <Reflection key={logs.length} habit={habit} logs={logs} today={data.today} busy={busy} save={(fields) => run(saveHabitCheckInAction, fields)} /> : null}
      {barrier ? <Body>Most recorded barrier: {barrier.label.toLowerCase()} in {barrier.count} check-ins. {barrier.suggestion}</Body> : null}

      <View style={{ gap: 12 }}>
        <Heading>Check-in history</Heading>
        {logs.length === 0 ? <Body muted>There are no saved check-ins yet.</Body> : null}
        {logs.slice().reverse().slice(0, shown).map((log) => <Body key={log.id}>{describeLog(habit, log)}</Body>)}
        {logs.length > shown ? <Button plain label="Show more" onPress={() => setShown(shown + HISTORY_STEP)} /> : null}
      </View>
    </Page>
  )
}

function describeLog(habit: Habit, log: HabitLog): string {
  const reflection = parseHabitReflection(log.note)
  const status = { completed: 'Full target', partial: 'Partial progress', skipped: getFailureReasonLabel(log.skipped_reason), rest: 'Intentional rest' }[log.status]
  const amount = loggedAmount(habit, log)
  return [`${day(log.log_date)}: ${status}`, amount ? `${amount} ${habit.unit ?? ''}`.trim() : null, reflection?.prevented, reflection?.systemArea, reflection?.adjustment ? `Next: ${reflection.adjustment}` : null, reflection?.additionalNote, displayHabitLogNote(log.note)]
    .filter(Boolean).join('\n')
}

function Reflection({ habit, logs, today, busy, save }: { habit: Habit; logs: HabitLog[]; today: string; busy: boolean; save: (fields: Record<string, string>) => Promise<string | null> }) {
  const dates = reflectionDays(habit, logs, today).slice(0, 10)
  const [open, setOpen] = useState(false)
  const [date, setDate] = useState(dates[0] ?? '')
  const saved = (on: string) => logs.find((log) => log.log_date === on)
  const start = (on: string) => ({ reason: saved(on)?.skipped_reason ?? 'forgot', ...{ prevented: '', systemArea: '', adjustment: '', additionalNote: '', ...parseHabitReflection(saved(on)?.note ?? null) } })
  const [fields, setFields] = useState(() => start(date))
  if (dates.length === 0) return null
  if (!open) return <Button plain label="Reflect on a missed day" onPress={() => setOpen(true)} />
  const text = (name: 'prevented' | 'systemArea' | 'adjustment' | 'additionalNote') => ({ value: fields[name], onChangeText: (value: string) => setFields({ ...fields, [name]: value }), multiline: true })
  return (
    <View style={{ gap: 14 }}>
      <Heading>Reflect on a missed day</Heading>
      <Choices label="Scheduled day" options={dates.map((value) => ({ value, label: formatDateKey(value) }))} value={[date]} onChange={([value]) => { setDate(value); setFields(start(value)) }} />
      <Choices label="What got in the way?" options={FAILURE_REASONS} value={[fields.reason]} onChange={([reason]) => setFields({ ...fields, reason })} />
      <Field label="What actually prevented this attempt?" maxLength={1200} {...text('prevented')} />
      <Field label="Was it the cue, environment, timing, difficulty or reward?" maxLength={1200} {...text('systemArea')} />
      <Field label="What small adjustment could help next time?" maxLength={1200} {...text('adjustment')} />
      <Field label="Anything else?" maxLength={2000} {...text('additionalNote')} />
      <Button label="Save reflection" disabled={busy} onPress={() => void save({ habitId: habit.id, logDate: date, origin: 'detail', mode: 'skip', skippedReason: fields.reason, prevented: fields.prevented, systemArea: fields.systemArea, adjustment: fields.adjustment, additionalNote: fields.additionalNote })} />
      <Button plain label="Cancel" onPress={() => setOpen(false)} />
    </View>
  )
}
