import { useState } from 'react'
import { View } from 'react-native'
import { saveHabitCheckInAction } from '@/features/habits/habit-actions'
import { displayHabitLogNote, type Habit, type HabitLog } from '@/features/habits/habit-domain'
import { loggedAmount } from '../data/habits'
import type { ActionFields } from '../platform/run-action'
import { Body, Button, Field } from './controls'

type Run = (action: (form: FormData) => Promise<unknown>, fields: ActionFields) => Promise<string | null>
type CheckInHabit = Pick<Habit, 'id' | 'name' | 'tracking_type' | 'target_value' | 'unit' | 'schedule'>
type CheckInLog = Pick<HabitLog, 'value' | 'duration_seconds'> & { status: string; note?: string | null }
const STATUS: Record<string, string> = { completed: 'Full target met', partial: 'Partial progress', skipped: 'Reflection saved', rest: 'Rest recorded' }

/** Give it a key that changes with the log, so the fields start again from what is saved. */
export function HabitCheckIn({ habit, log, date, origin, busy, run }: { habit: CheckInHabit; log?: CheckInLog;date: string; origin: 'overview' | 'detail'; busy: boolean; run: Run }) {
  const [value, setValue] = useState(loggedAmount(habit, log))
  const [note, setNote] = useState(displayHabitLogNote(log?.note ?? null) ?? '')
  const { twoMinuteVersion, smallestCompletion } = habit.schedule.behavior
  const measured = habit.tracking_type !== 'boolean'
  const save = (mode: 'complete' | 'minimum' | 'undo') => void run(saveHabitCheckInAction, { habitId: habit.id, logDate: date, origin, mode, value: value.replace(',', '.'), note: origin === 'detail' ? note : '' })
  const done = log?.status === 'completed'

  return (
    <View style={{ gap: 10 }}>
      {twoMinuteVersion && !done ? <Body muted>On a hard day: {twoMinuteVersion}</Body> : null}
      {measured ? (
        <Field label={`${habit.tracking_type === 'duration' ? 'Time' : 'Amount'} in ${habit.unit || (habit.tracking_type === 'duration' ? 'minutes' : 'units')}${habit.target_value === null ? '' : ` (target ${habit.target_value})`}`}
          accessibilityLabel={`${habit.name}, ${habit.unit ?? 'amount'}`} value={value} onChangeText={setValue} keyboardType="decimal-pad" />
      ) : null}
      {origin === 'detail' ? <Field label="Note" value={note} onChangeText={setNote} maxLength={3000} multiline /> : null}
      {log ? <Body>{STATUS[log.status] ?? 'Logged'}</Body> : null}
      {!done || measured || origin === 'detail' ? <Button label={measured || done ? 'Save check-in' : 'Mark complete'} disabled={busy || (measured && !value.trim())} onPress={() => save('complete')} /> : null}
      {!done && log?.status !== 'partial' && (twoMinuteVersion || smallestCompletion) ? <Button plain label={measured ? 'Log a smaller amount' : 'Log the small version'} disabled={busy || (measured && !value.trim())} onPress={() => save('minimum')} /> : null}
      {log ? <Button plain label="Undo" disabled={busy} onPress={() => save('undo')} /> : null}
    </View>
  )
}
