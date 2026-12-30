import type { Habit, HabitSchedule } from './habit-domain.ts'

export function cadenceForDays(days: readonly number[]): Habit['cadence_type'] {
  if (days.length === 7) return 'daily'
  if (days.length === 1) return 'weekly'
  return 'custom'
}

type NewHabit = { name: string; description: string; pillar: string; trackingType: string; targetValue: number | null; unit: string }

/** The row of a new habit. A yes/no habit has no amount, whatever the form sent. */
export function habitRow(input: NewHabit, schedule: HabitSchedule) {
  const measured = input.trackingType !== 'boolean'
  return {
    name: input.name,
    description: input.description || null,
    pillar: input.pillar,
    cadence_type: cadenceForDays(schedule.daysOfWeek),
    schedule,
    tracking_type: input.trackingType,
    target_value: measured ? input.targetValue : null,
    unit: measured ? input.unit : null,
    active: true,
  }
}
