import { useLocalSearchParams, useRouter } from 'expo-router'
import { useState } from 'react'
import { createHabitAction, updateHabitAction } from '@/features/habits/habit-actions'
import { HABIT_PILLARS, PILLAR_LABELS, WEEKDAYS } from '@/features/habits/habit-domain'
import { getHabitManagementData, type HabitManagementData } from '@/features/habits/habit-service'
import { habitFormValues, habitNotice, type HabitForm } from '../../data/habits'
import { Body, Button, Choices, Field, Heading } from '../../ui/controls'
import { Page } from '../../ui/page'
import { useSection } from '../../ui/use-section'

type TextName = { [Name in keyof HabitForm]-?: HabitForm[Name] extends string ? Name : never }[keyof HabitForm]
const DESIGN: Array<{ heading: string; fields: Array<[TextName, string, string]> }> = [
  { heading: 'The person you are becoming', fields: [
    ['identity', 'Identity', 'I am someone who...'], ['cue', 'Trigger or cue', 'After I..., I will...'], ['craving', 'What you hope to feel or get', ''],
    ['routine', 'The routine', 'The smallest clear action I will take...'], ['reward', 'Immediate reward', ''],
  ] },
  { heading: 'Make the next attempt easier', fields: [
    ['twoMinuteVersion', 'Two-minute version', 'Read one page instead of twenty'], ['smallestCompletion', 'Smallest acceptable completion', ''],
    ['environmentPrep', 'What can you prepare beforehand?', ''], ['friction', 'What friction gets in the way?', ''], ['environmentChange', 'What could change in your environment?', ''],
  ] },
  { heading: 'Four ways to improve the system', fields: [['obvious', 'Make it obvious', ''], ['attractive', 'Make it attractive', ''], ['easy', 'Make it easy', ''], ['satisfying', 'Make it satisfying', '']] },
]

export default function EditHabit() {
  const { habitId } = useLocalSearchParams<{ habitId?: string }>()
  const section = useSection(getHabitManagementData, habitNotice)
  const { data } = section
  const missing = data && habitId && !data.habits.some(({ id }) => id === habitId)
  return (
    <Page title={habitId ? 'Edit habit' : 'New habit'} section={section}>
      {missing ? <Body>This habit is no longer here.</Body> : data ? <HabitEditor data={data} habitId={habitId} busy={section.busy} run={section.run} /> : null}
    </Page>
  )
}

/** Its fields start from the saved habit once, so a sync while typing doesn't replace what was typed. */
function HabitEditor({ data, habitId, busy, run }: { data: HabitManagementData; habitId?: string; busy: boolean; run: ReturnType<typeof useSection>['run'] }) {
  const router = useRouter()
  const [form, setForm] = useState<HabitForm>(() => habitFormValues(data.today, data.habits.find(({ id }) => id === habitId)))
  const set = (changed: Partial<HabitForm>) => setForm((now) => ({ ...now, ...changed }) as HabitForm)
  const text = (name: TextName) => ({ value: String(form[name] ?? ''), onChangeText: (value: string) => set({ [name]: value }) })
  const others = data.relatedHabits.filter(({ id }) => id !== habitId).map(({ id, name, active }) => ({ value: id, label: active ? name : `${name} (archived)` }))
  const measured = form.trackingType !== 'boolean'

  async function save() {
    const path = await run(habitId ? updateHabitAction : createHabitAction, { ...form, targetValue: form.targetValue.replace(',', '.') })
    if (!path) return
    if (habitId) router.back()
    else router.replace(path as '/habits')
  }

  return (
    <>
      <Field label="Habit name" maxLength={120} placeholder="e.g. Take a short walk" {...text('name')} />
      <Choices label="Pillar" options={HABIT_PILLARS.map((value) => ({ value, label: PILLAR_LABELS[value] }))} value={[form.pillar]} onChange={([pillar]) => set({ pillar })} />
      <Choices label="How will you track it?" options={[{ value: 'boolean', label: 'A simple check-in' }, { value: 'numeric', label: 'A measured amount' }, { value: 'duration', label: 'Time spent' }]}
        value={[form.trackingType]} onChange={([trackingType]) => set({ trackingType: trackingType as HabitForm['trackingType'] })} />
      {measured ? <Field label="Full target" keyboardType="decimal-pad" placeholder="e.g. 20" {...text('targetValue')} /> : null}
      {measured ? <Field label="Measurement unit" maxLength={32} placeholder="pages, minutes, glasses" autoCapitalize="none" {...text('unit')} /> : null}
      <Field label="Description" maxLength={2000} multiline {...text('description')} />

      <Heading>When it belongs in your week</Heading>
      <Choices many label="Scheduled days" options={WEEKDAYS.map(({ value, short }) => ({ value: String(value), label: short }))} value={form.daysOfWeek} onChange={(daysOfWeek) => set({ daysOfWeek })} />
      <Field label="Start date (YYYY-MM-DD)" maxLength={10} keyboardType="numbers-and-punctuation" {...text('startDate')} />
      <Field label="End date (YYYY-MM-DD), optional" maxLength={10} keyboardType="numbers-and-punctuation" {...text('endDate')} />
      <Field label="A useful time (24-hour, HH:MM), optional" maxLength={5} keyboardType="numbers-and-punctuation" placeholder="07:30" {...text('timeOfDay')} />
      <Field label="A useful place, optional" maxLength={160} {...text('location')} />

      <Heading>Design the behavior</Heading>
      <Body muted>All of this is optional. Add one useful adjustment rather than everything at once.</Body>
      {DESIGN.map(({ heading, fields }) => [
        <Heading key={heading}>{heading}</Heading>,
        ...fields.map(([name, label, placeholder]) => <Field key={name} label={label} placeholder={placeholder} maxLength={500} multiline {...text(name)} />),
      ])}
      {others.length ? <Choices label="After which existing routine?" options={[{ value: '', label: 'None' }, ...others]} value={[form.stackAfterHabitId]} onChange={([stackAfterHabitId]) => set({ stackAfterHabitId })} /> : null}
      {others.length ? <Choices many label="Related habits" options={others} value={form.relatedHabitIds} onChange={(relatedHabitIds) => set({ relatedHabitIds })} /> : null}
      <Choices many label="Keystone" options={[{ value: 'on', label: 'A potential keystone habit' }]} value={form.isKeystone ? ['on'] : []} onChange={([chosen]) => set({ isKeystone: chosen ? 'on' : '' })} />

      <Button label={busy ? 'Saving…' : habitId ? 'Save changes' : 'Create habit'} disabled={busy || !form.name.trim() || form.daysOfWeek.length === 0 || (measured && (!form.targetValue.trim() || !form.unit.trim()))} onPress={() => void save()} />
    </>
  )
}
