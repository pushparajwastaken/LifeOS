import { useRouter } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import { deletePhysicalEntryAction, logBodyAction, logRunAction, logSleepAction, logWorkoutAction } from '@/features/physical/physical-actions'
import { formatNumber } from '@/features/physical/physical-domain'
import { plural } from '@/features/pillars/pillar-domain'
import { readableDate } from '../../data/form-fields'
import { describeActivity, loadPhysical, physicalForms } from '../../data/physical'
import { Body, Choices, Heading, Notice } from '../../ui/controls'
import { Entry } from '../../ui/entry'
import { Fold, Form } from '../../ui/form'
import { Page } from '../../ui/page'
import { useSection } from '../../ui/use-section'
import { WeekBars } from '../../ui/week-bars'

const KINDS = {
  workout: { label: 'Workout or rest day', action: logWorkoutAction, submit: 'Save workout' }, run: { label: 'Run', action: logRunAction, submit: 'Save run' },
  sleep: { label: 'Sleep', action: logSleepAction, submit: 'Save sleep' }, body: { label: 'Body', action: logBodyAction, submit: 'Save measurements' },
} as const
type Kind = keyof typeof KINDS

export default function Physical() {
  const router = useRouter()
  const section = useSection(loadPhysical)
  const { data, busy, run } = section
  const [kind, setKind] = useState<Kind>('workout')
  if (!data) return <Page title="Physical" section={section}>{null}</Page>

  const { thisWeek, series, weeks, activity, today, timeZone, latestWeight: weight, weightChange } = data
  const days = [...new Set(activity.map(({ date }) => date))]
  const opens = (path: string) => { if (path.startsWith('/physical/workouts/')) router.push(path as '/physical') }
  return (
    <Page title="Physical" section={section}>
      {data.hasLoadError ? <Notice tone="error" text="Some records could not be read." /> : null}
      <Body>This week: {plural(thisWeek.workouts, 'workout')}, {formatNumber(thisWeek.km)} km run{thisWeek.sleepAverage === null ? '' : `, ${formatNumber(thisWeek.sleepAverage)} h sleep on average`}</Body>
      {weight ? <Body>Latest weight: {formatNumber(weight.weight)} {weight.unit}{weightChange ? ` (${weightChange.change > 0 ? '+' : ''}${formatNumber(weightChange.change)} ${weightChange.unit} in four weeks)` : ''}</Body> : null}

      <Fold plain={false} label="Add entry">
        <Choices label="What are you logging?" options={Object.entries(KINDS).map(([value, { label }]) => ({ value, label }))} value={[kind]} onChange={([next]) => setKind(next as Kind)} />
        <Form key={kind} fields={physicalForms(data)[kind]} action={KINDS[kind].action} submit={KINDS[kind].submit} run={run} busy={busy} onSaved={opens} />
      </Fold>

      {activity.length || series.workouts.some(Boolean) || series.km.some(Boolean) || series.sleepHours.some((value) => value !== null) ? (
        <View style={{ gap: 20 }}>
          <Heading>Last 8 weeks</Heading>
          <WeekBars title="Workouts" weeks={weeks} values={series.workouts} format={String} />
          <WeekBars title="Running distance" weeks={weeks} values={series.km} format={(value) => `${formatNumber(value)} km`} />
          <WeekBars title="Average sleep" weeks={weeks} values={series.sleepHours} format={(value) => `${formatNumber(value)} h`} />
        </View>
      ) : null}

      <Heading>Last 14 days</Heading>
      {days.length === 0 ? <Body muted>Nothing logged in the last two weeks.</Body> : null}
      {days.map((date) => (
        <View key={date}>
          <Body muted>{date === today ? 'Today' : readableDate(date)}</Body>
          {activity.filter((item) => item.date === date).map((item) => (
            <Entry key={`${item.kind}-${item.id}`} {...describeActivity(item, timeZone)} busy={busy} onDelete={() => void run(deletePhysicalEntryAction, { kind: item.kind, entryId: item.id })}
              onPress={item.kind === 'workout' && !item.workout.rest_day ? () => router.push({ pathname: '/physical/workouts/[workoutId]', params: { workoutId: item.id } }) : undefined} />
          ))}
        </View>
      ))}
    </Page>
  )
}
